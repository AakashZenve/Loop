package com.loopiaz.config;

import com.loopiaz.service.AuthService;
import com.loopiaz.service.SecurityMonitorService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Adds OWASP security headers (including CSP), enforces HTTP method allowlists,
 * performs path/query WAF filtering, enforces CSRF validation on cookie-authenticated
 * mutating requests, and applies distributed per-IP rate limiting.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class SecurityAndRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;
    private static final int MAX_LOCAL_ENTRIES = 50_000;
    private static final Set<String> ALLOWED_METHODS = Set.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD");
    private static final Set<String> MUTATING_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");
    private static final Set<String> CSRF_EXEMPT_PATHS = Set.of(
            "/api/auth/login",
            "/api/auth/register",
            "/api/auth/refresh",
            "/api/auth/mfa/verify",
            "/api/auth/phone/send-otp",
            "/api/auth/phone/verify-login",
            "/api/auth/phone/register",
            "/api/auth/password-reset/send-otp",
            "/api/auth/password-reset/confirm",
            "/api/payments/razorpay/webhook",
            "/api/support/tickets",
            "/api/casting/apply"
    );

    private static final DefaultRedisScript<Long> ATOMIC_INCR_EXPIRE_SCRIPT = new DefaultRedisScript<>(
            "local c = redis.call('INCR', KEYS[1])\n" +
            "if c == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1])) end\n" +
            "return c",
            Long.class
    );

    private final boolean rateLimitEnabled;
    private final int apiRpm;
    private final int authRpm;
    private final int adminRpm;
    private final int paymentRpm;
    private final Set<String> allowedOrigins;
    private final String instanceId;
    private final StringRedisTemplate redisTemplate;
    private final RequestIpResolver requestIpResolver;
    private final SecurityMonitorService securityMonitorService;

    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    public SecurityAndRateLimitFilter(
            @Value("${loopiaz.ratelimit.enabled:true}") boolean rateLimitEnabled,
            @Value("${loopiaz.ratelimit.api-rpm:600}") int apiRpm,
            @Value("${loopiaz.ratelimit.auth-rpm:60}") int authRpm,
            @Value("${loopiaz.ratelimit.admin-rpm:120}") int adminRpm,
            @Value("${loopiaz.ratelimit.payment-rpm:60}") int paymentRpm,
            @Value("${loopiaz.cors.allowed-origins:http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173}") String allowedOriginsCsv,
            @Value("${server.port:8080}") String serverPort,
            RequestIpResolver requestIpResolver,
            SecurityMonitorService securityMonitorService,
            @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.rateLimitEnabled = rateLimitEnabled;
        this.apiRpm = apiRpm;
        this.authRpm = authRpm;
        this.adminRpm = adminRpm;
        this.paymentRpm = paymentRpm;
        this.allowedOrigins = new HashSet<>(Arrays.stream(allowedOriginsCsv.split(","))
                .map(s -> s == null ? "" : s.trim())
                .filter(s -> !s.isEmpty())
                .toList());
        this.requestIpResolver = requestIpResolver;
        this.securityMonitorService = securityMonitorService;
        this.redisTemplate = redisTemplate;

        String host = "local";
        try {
            host = InetAddress.getLocalHost().getHostName();
        } catch (Exception ignored) {
        }
        this.instanceId = computeOpaqueInstanceId(host + ":" + serverPort);
    }

    private static String computeOpaqueInstanceId(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder("lpz-");
            for (int i = 0; i < 4; i++) {
                sb.append(String.format("%02x", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return "lpz-node";
        }
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain) throws ServletException, IOException {

        setSecurityHeaders(request, response);

        String method = request.getMethod() != null ? request.getMethod().toUpperCase(Locale.ROOT) : "GET";
        if (!ALLOWED_METHODS.contains(method)) {
            writeJsonError(response, HttpStatus.METHOD_NOT_ALLOWED, "HTTP method not permitted.");
            return;
        }

        String path = request.getRequestURI();
        String clientIp = requestIpResolver.resolveClientIp(request);

        if (isMaliciousRequestUriOrQuery(request)) {
            securityMonitorService.recordEvent("WAF_BLOCKED_REQUEST", "WARN", null, clientIp, path,
                    "Blocked suspicious path traversal, null-byte, or injection pattern in URL/query");
            writeJsonError(response, HttpStatus.FORBIDDEN, "Request blocked by security policy.");
            return;
        }

        if (rateLimitEnabled && path != null && path.startsWith("/api/")
                && !path.startsWith("/api/health")) {
            String bucketPrefix;
            int limit;
            if (path.startsWith("/api/auth/")) {
                bucketPrefix = "auth:";
                limit = authRpm;
            } else if (path.startsWith("/api/admin/")) {
                bucketPrefix = "admin:";
                limit = adminRpm;
            } else if (path.startsWith("/api/payments/")) {
                bucketPrefix = "pay:";
                limit = paymentRpm;
            } else {
                bucketPrefix = "api:";
                limit = apiRpm;
            }

            if (!tryAcquire(bucketPrefix + clientIp, limit)) {
                securityMonitorService.recordEvent("RATE_LIMIT_EXCEEDED", "WARN", null, clientIp, path,
                        "Rate limit exceeded for bucket " + bucketPrefix);
                response.setHeader("Retry-After", "60");
                writeJsonError(response, HttpStatus.TOO_MANY_REQUESTS,
                        "Too many requests. Please slow down and try again shortly.");
                return;
            }
        }

        // Enforce Origin check on refresh and full CSRF check on cookie-authenticated mutating endpoints
        if ("/api/auth/refresh".equals(path) && MUTATING_METHODS.contains(method)) {
            String origin = request.getHeader("Origin");
            if (origin != null && !origin.isBlank() && !allowedOrigins.contains(origin.trim())) {
                securityMonitorService.recordEvent("CSRF_VALIDATION_FAILED", "WARN", null, clientIp, path,
                        "Blocked untrusted Origin on /api/auth/refresh");
                writeJsonError(response, HttpStatus.FORBIDDEN, "CSRF validation failed. Untrusted origin.");
                return;
            }
        }
        if (requiresCsrfCheck(request, method, path)) {
            if (!validateCsrf(request)) {
                securityMonitorService.recordEvent("CSRF_VALIDATION_FAILED", "WARN", null, clientIp, path,
                        "Missing or invalid X-CSRF-TOKEN / Origin on cookie-authenticated request");
                writeJsonError(response, HttpStatus.FORBIDDEN, "CSRF validation failed. Please refresh and try again.");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private void setSecurityHeaders(HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        response.setHeader("X-XSS-Protection", "0");
        response.setHeader("Content-Security-Policy",
                "default-src 'self'; " +
                "script-src 'self' https://checkout.razorpay.com; " +
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
                "font-src 'self' https://fonts.gstatic.com; " +
                "img-src 'self' data: blob: https:; " +
                "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://www.youtube.com https://player.vimeo.com; " +
                "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com; " +
                "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'");
        response.setHeader("X-Instance-Id", instanceId);

        String path = request.getRequestURI();
        if (path != null && (path.startsWith("/api/auth/") || path.startsWith("/api/admin/") || path.startsWith("/api/payments/"))) {
            response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
            response.setHeader("Pragma", "no-cache");
        }
    }

    private boolean isMaliciousRequestUriOrQuery(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String qs = request.getQueryString();
        String combined = ((uri != null ? uri : "") + "?" + (qs != null ? qs : "")).toLowerCase(Locale.ROOT);

        if (combined.contains("\0") || combined.contains("%00") || combined.contains("..") || combined.contains("%2e%2e")) {
            return true;
        }
        if (qs != null && !qs.isBlank() && containsInjectionPattern(qs)) {
            return true;
        }
        if ("GET".equalsIgnoreCase(request.getMethod())) {
            for (String[] values : request.getParameterMap().values()) {
                if (values == null) continue;
                for (String v : values) {
                    if (containsInjectionPattern(v)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    private boolean containsInjectionPattern(String raw) {
        if (raw == null || raw.isBlank()) return false;
        String decoded = raw.toLowerCase(Locale.ROOT)
                .replace("%20", " ").replace("+", " ").replace("%27", "'").replace("%22", "\"");
        return decoded.contains("<script") || decoded.contains("javascript:")
                || decoded.contains("union select") || decoded.contains("union all select")
                || decoded.contains("sleep(") || decoded.contains("benchmark(")
                || decoded.contains("information_schema");
    }

    private boolean requiresCsrfCheck(HttpServletRequest request, String method, String path) {
        if (!MUTATING_METHODS.contains(method) || path == null || !path.startsWith("/api/")) {
            return false;
        }
        if (CSRF_EXEMPT_PATHS.contains(path)) {
            return false;
        }
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            return false; // Explicit Authorization header is not sent automatically by browsers
        }
        String accessCookie = AuthService.extractCookie(request, AuthService.ACCESS_COOKIE_NAME);
        String refreshCookie = AuthService.extractCookie(request, AuthService.REFRESH_COOKIE_NAME);
        return (accessCookie != null && !accessCookie.isBlank()) || (refreshCookie != null && !refreshCookie.isBlank());
    }

    private boolean validateCsrf(HttpServletRequest request) {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank() && !allowedOrigins.contains(origin.trim())) {
            return false;
        }
        String cookieToken = AuthService.extractCookie(request, AuthService.CSRF_COOKIE_NAME);
        String headerToken = request.getHeader(AuthService.CSRF_HEADER_NAME);
        if (cookieToken == null || cookieToken.isBlank() || headerToken == null || headerToken.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                cookieToken.trim().getBytes(StandardCharsets.UTF_8),
                headerToken.trim().getBytes(StandardCharsets.UTF_8)
        );
    }

    private void writeJsonError(HttpServletResponse response, HttpStatus status, String message) throws IOException {
        response.setStatus(status.value());
        response.setContentType("application/json");
        response.getWriter().write("{\"success\":false,\"error\":\"" + message.replace("\"", "\\\"") + "\"}");
    }

    private boolean tryAcquire(String key, int limit) {
        if (redisTemplate != null) {
            try {
                long bucket = System.currentTimeMillis() / WINDOW_MS;
                String redisKey = "loopiaz:rl:" + key + ":" + bucket;
                Long count = redisTemplate.execute(
                        Objects.requireNonNull(ATOMIC_INCR_EXPIRE_SCRIPT),
                        Objects.requireNonNull(Collections.singletonList(redisKey)),
                        "65"
                );
                if (count != null) {
                    return count <= limit;
                }
            } catch (Exception ignored) {
            }
        }
        return tryAcquireLocal(key, limit);
    }

    private boolean tryAcquireLocal(String key, int limit) {
        long now = System.currentTimeMillis();
        if (counters.size() > MAX_LOCAL_ENTRIES) {
            counters.entrySet().removeIf(e -> now - e.getValue().windowStart >= WINDOW_MS);
            if (counters.size() > MAX_LOCAL_ENTRIES) {
                counters.clear();
            }
        }
        WindowCounter counter = counters.compute(key, (k, existing) -> {
            if (existing == null || now - existing.windowStart >= WINDOW_MS) {
                return new WindowCounter(now);
            }
            return existing;
        });
        return counter.count.incrementAndGet() <= limit;
    }

    private static final class WindowCounter {
        final long windowStart;
        final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long windowStart) {
            this.windowStart = windowStart;
        }
    }
}
