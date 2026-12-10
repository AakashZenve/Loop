package com.loopiaz.service;

import com.loopiaz.config.RequestIpResolver;
import com.loopiaz.model.CrewMember;
import com.loopiaz.model.StudioProfile;
import com.loopiaz.model.User;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.StudioProfileRepository;
import com.loopiaz.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class AuthService {

    public static final String ACCESS_COOKIE_NAME = "lpz_access";
    public static final String REFRESH_COOKIE_NAME = "lpz_refresh";
    public static final String CSRF_COOKIE_NAME = "XSRF-TOKEN";
    public static final String CSRF_HEADER_NAME = "X-CSRF-TOKEN";

    private static final Set<String> COMMON_WEAK_PASSWORDS = Set.of(
            "password", "password1", "password123", "12345678", "123456789", "qwerty123",
            "admin123", "letmein1", "welcome1", "loopiaz123", "iloveyou1");

    private final UserRepository userRepository;
    private final StudioProfileRepository studioProfileRepository;
    private final CrewMemberRepository crewMemberRepository;
    private final SessionTokenService sessionTokenService;
    private final SecurityMonitorService securityMonitorService;
    private RequestIpResolver requestIpResolver;
    private final PrivacyConsentService privacyConsentService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(12);

    private final Duration accessTokenTtl;
    private final Duration refreshTokenTtl;
    private final boolean cookieSecure;
    private final String cookieSameSite;
    private final int maxFailedAttempts;
    private final long lockoutMinutes;
    private final boolean allowLegacyPlaintext;
    private final boolean adminMfaRequired;

    public AuthService(
            UserRepository userRepository,
            StudioProfileRepository studioProfileRepository,
            CrewMemberRepository crewMemberRepository,
            SessionTokenService sessionTokenService,
            SecurityMonitorService securityMonitorService,
            PrivacyConsentService privacyConsentService,
            @Value("${loopiaz.auth.access-token-ttl-minutes:15}") long accessTtlMinutes,
            @Value("${loopiaz.auth.refresh-token-ttl-days:14}") long refreshTtlDays,
            @Value("${loopiaz.auth.cookie-secure:false}") boolean cookieSecure,
            @Value("${loopiaz.auth.cookie-same-site:Lax}") String cookieSameSite,
            @Value("${loopiaz.auth.max-failed-attempts:5}") int maxFailedAttempts,
            @Value("${loopiaz.auth.lockout-minutes:15}") long lockoutMinutes,
            @Value("${loopiaz.auth.allow-legacy-plaintext:false}") boolean allowLegacyPlaintext,
            @Value("${loopiaz.auth.admin-mfa-required:true}") boolean adminMfaRequired) {
        this.userRepository = userRepository;
        this.studioProfileRepository = studioProfileRepository;
        this.crewMemberRepository = crewMemberRepository;
        this.sessionTokenService = sessionTokenService;
        this.securityMonitorService = securityMonitorService;
        this.privacyConsentService = privacyConsentService;
        this.accessTokenTtl = Duration.ofMinutes(Math.max(5L, accessTtlMinutes));
        this.refreshTokenTtl = Duration.ofDays(Math.max(1L, refreshTtlDays));
        this.cookieSecure = cookieSecure;
        this.cookieSameSite = (cookieSameSite == null || cookieSameSite.isBlank()) ? "Lax" : cookieSameSite.trim();
        this.maxFailedAttempts = Math.max(3, maxFailedAttempts);
        this.lockoutMinutes = Math.max(1L, lockoutMinutes);
        this.allowLegacyPlaintext = allowLegacyPlaintext;
        this.adminMfaRequired = adminMfaRequired;
    }

    @Autowired(required = false)
    public void setRequestIpResolver(RequestIpResolver requestIpResolver) {
        this.requestIpResolver = requestIpResolver;
    }

    private String resolveClientIp(HttpServletRequest request) {
        if (request == null) return null;
        return requestIpResolver != null ? requestIpResolver.resolveClientIp(request) : request.getRemoteAddr();
    }

    public record AuthenticatedPrincipal(User user, boolean mfaVerified, boolean mfaRestricted, String familyId) {
    }

    public boolean isAdminMfaRequired() {
        return adminMfaRequired;
    }

    public String hashPassword(String rawPassword) {
        return passwordEncoder.encode(rawPassword);
    }

    public Optional<String> validatePasswordStrength(String password) {
        if (password == null || password.length() < 8) {
            return Optional.of("Password must be at least 8 characters long.");
        }
        if (password.length() > 128) {
            return Optional.of("Password must not exceed 128 characters.");
        }
        String lower = password.toLowerCase(Locale.ROOT).trim();
        if (COMMON_WEAK_PASSWORDS.contains(lower)) {
            return Optional.of("Please choose a stronger, less predictable password.");
        }
        boolean hasLetter = password.chars().anyMatch(Character::isLetter);
        boolean hasDigitOrSymbol = password.chars()
                .anyMatch(ch -> Character.isDigit(ch) || !Character.isLetterOrDigit(ch));
        if (!hasLetter || !hasDigitOrSymbol) {
            return Optional.of("Password must include both letters and at least one number or symbol.");
        }
        return Optional.empty();
    }

    public boolean isAccountLocked(User user) {
        return user != null && user.getLockedUntil() != null && user.getLockedUntil().isAfter(Instant.now());
    }

    public void recordFailedLogin(User user, String clientIp) {
        if (user == null)
            return;
        int next = user.getFailedLoginAttempts() + 1;
        user.setFailedLoginAttempts(next);
        if (next >= maxFailedAttempts) {
            user.setLockedUntil(Instant.now().plus(lockoutMinutes, ChronoUnit.MINUTES));
            securityMonitorService.recordEvent(
                    "AUTH_LOCKOUT",
                    "WARN",
                    user.getId(),
                    clientIp,
                    SecurityMonitorService.maskEmail(user.getEmail()),
                    "Account locked for " + lockoutMinutes + " minutes after " + next + " failed attempts");
        } else {
            securityMonitorService.recordEvent(
                    "AUTH_LOGIN_FAILURE",
                    "INFO",
                    user.getId(),
                    clientIp,
                    SecurityMonitorService.maskEmail(user.getEmail()),
                    "Failed login attempt " + next + " of " + maxFailedAttempts);
        }
        userRepository.save(user);
    }

    public void resetFailedLogins(User user) {
        if (user == null)
            return;
        if (user.getFailedLoginAttempts() != 0 || user.getLockedUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
            userRepository.save(user);
        }
    }

    /**
     * Verifies password against BCrypt hash. Plaintext legacy upgrade is disabled
     * by default.
     */
    public boolean verifyAndUpgradePassword(String rawPassword, User user) {
        if (rawPassword == null || user == null || user.getPassword() == null) {
            return false;
        }
        String stored = user.getPassword();
        if (stored.startsWith("$2a$") || stored.startsWith("$2b$") || stored.startsWith("$2y$")) {
            return passwordEncoder.matches(rawPassword, stored);
        }
        if (allowLegacyPlaintext && rawPassword.equals(stored)) {
            user.setPassword(passwordEncoder.encode(rawPassword));
            user.setPasswordChangedAt(Instant.now());
            userRepository.save(user);
            return true;
        }
        return false;
    }

    public User authenticate(String authHeader) {
        return authenticate(authHeader, null);
    }

    public User authenticate(String authHeader, HttpServletRequest request) {
        AuthenticatedPrincipal principal = authenticatePrincipal(authHeader, request);
        if (principal == null)
            return null;
        if (principal.mfaRestricted()) {
            return null;
        }
        return principal.user();
    }

    public AuthenticatedPrincipal authenticatePrincipal(String authHeader, HttpServletRequest request) {
        String token = extractAccessToken(authHeader, request);
        if (token == null || token.isBlank()) {
            return null;
        }
        Optional<SessionTokenService.ResolvedAccess> resolvedOpt = sessionTokenService.resolveAccess(token);
        if (resolvedOpt.isPresent()) {
            SessionTokenService.ResolvedAccess resolved = resolvedOpt.get();
            Optional<User> userOpt = userRepository.findById(Objects.requireNonNull(resolved.userId()));
            if (userOpt.isEmpty()) {
                return null;
            }
            User user = userOpt.get();
            if (user.getTokenVersion() != resolved.tokenVersion()) {
                sessionTokenService.invalidateSessionByAccessToken(token);
                return null;
            }
            return new AuthenticatedPrincipal(user, resolved.mfaVerified(), resolved.mfaRestricted(),
                    resolved.familyId());
        }
        return null;
    }

    public static String extractAccessToken(String authHeader, HttpServletRequest request) {
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String t = authHeader.substring(7).trim();
            if (!t.isEmpty())
                return t;
        }
        if (request != null) {
            String cookieVal = extractCookie(request, ACCESS_COOKIE_NAME);
            if (cookieVal != null && !cookieVal.isBlank()) {
                return cookieVal.trim();
            }
        }
        return null;
    }

    public static String extractCookie(HttpServletRequest request, String name) {
        if (request == null || request.getCookies() == null)
            return null;
        for (Cookie c : request.getCookies()) {
            if (name.equals(c.getName())) {
                return c.getValue();
            }
        }
        return null;
    }

    public SessionTokenService.IssuedSession issueSession(
            User user,
            boolean mfaVerified,
            boolean mfaRestricted,
            HttpServletRequest request,
            HttpServletResponse response) {
        String clientIp = resolveClientIp(request);
        String ua = request != null ? request.getHeader("User-Agent") : null;
        SessionTokenService.IssuedSession issued = sessionTokenService.createSession(
                user.getId(),
                user.getTokenVersion(),
                mfaVerified,
                mfaRestricted,
                accessTokenTtl,
                refreshTokenTtl,
                clientIp,
                ua,
                null);
        if (response != null) {
            writeAuthCookies(response, issued);
        }
        return issued;
    }

    public String issueToken(User user) {
        SessionTokenService.IssuedSession issued = sessionTokenService.createSession(
                user.getId(),
                user.getTokenVersion(),
                !user.isAdmin() || !adminMfaRequired,
                false,
                accessTokenTtl,
                refreshTokenTtl,
                null,
                null,
                null);
        return issued.accessToken();
    }

    public record RefreshOutcome(User user, SessionTokenService.IssuedSession session) {
    }

    public Optional<RefreshOutcome> refreshSession(
            String refreshToken,
            HttpServletRequest request,
            HttpServletResponse response) {
        if (refreshToken == null || refreshToken.isBlank())
            return Optional.empty();
        Optional<Long> userIdOpt = sessionTokenService.findRefreshSessionUserId(refreshToken);
        if (userIdOpt.isEmpty())
            return Optional.empty();
        Optional<User> userOpt = userRepository.findById(Objects.requireNonNull(userIdOpt.get()));
        if (userOpt.isEmpty())
            return Optional.empty();

        User user = userOpt.get();
        String clientIp = resolveClientIp(request);
        String ua = request != null ? request.getHeader("User-Agent") : null;

        Optional<SessionTokenService.IssuedSession> rotated = sessionTokenService.rotateRefreshToken(
                refreshToken,
                user.getTokenVersion(),
                accessTokenTtl,
                refreshTokenTtl,
                clientIp,
                ua);
        if (rotated.isPresent() && response != null) {
            writeAuthCookies(response, rotated.get());
        }
        return rotated.map(s -> new RefreshOutcome(user, s));
    }

    public boolean canRefreshSession(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank())
            return false;
        return sessionTokenService.findActiveRefreshSession(refreshToken)
                .flatMap(session -> userRepository.findById(Objects.requireNonNull(session.getUserId()))
                        .filter(user -> user.getTokenVersion() == session.getTokenVersion()))
                .isPresent();
    }

    public void writeAuthCookies(HttpServletResponse response, SessionTokenService.IssuedSession issued) {
        String csrfToken = Objects.requireNonNull(sessionTokenService.generateOpaqueToken("csrf", 24));
        ResponseCookie accessCookie = ResponseCookie.from(ACCESS_COOKIE_NAME, Objects.requireNonNull(issued.accessToken()))
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path("/")
                .maxAge(Objects.requireNonNull(accessTokenTtl))
                .build();
        ResponseCookie refreshCookie = ResponseCookie.from(REFRESH_COOKIE_NAME, Objects.requireNonNull(issued.refreshToken()))
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path("/api/auth")
                .maxAge(Objects.requireNonNull(refreshTokenTtl))
                .build();
        ResponseCookie csrfCookie = ResponseCookie.from(CSRF_COOKIE_NAME, csrfToken)
                .httpOnly(false)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path("/")
                .maxAge(Objects.requireNonNull(refreshTokenTtl))
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, accessCookie.toString());
        response.addHeader(HttpHeaders.SET_COOKIE, refreshCookie.toString());
        response.addHeader(HttpHeaders.SET_COOKIE, csrfCookie.toString());
    }

    public void clearAuthCookies(HttpServletResponse response) {
        if (response == null)
            return;
        for (String[] spec : new String[][] {
                { ACCESS_COOKIE_NAME, "/", "true" },
                { REFRESH_COOKIE_NAME, "/api/auth", "true" },
                { CSRF_COOKIE_NAME, "/", "false" }
        }) {
            ResponseCookie cleared = ResponseCookie.from(Objects.requireNonNull(spec[0]), "")
                    .httpOnly(Boolean.parseBoolean(spec[2]))
                    .secure(cookieSecure)
                    .sameSite(cookieSameSite)
                    .path(Objects.requireNonNull(spec[1]))
                    .maxAge(0)
                    .build();
            response.addHeader(HttpHeaders.SET_COOKIE, cleared.toString());
        }
    }

    public void revokeToken(String token) {
        if (token == null || token.isBlank())
            return;
        sessionTokenService.invalidateSessionByAccessToken(token);
    }

    public void revokeRefreshToken(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank())
            return;
        sessionTokenService.invalidateSessionByRefreshToken(refreshToken);
    }

    @Transactional
    public void revokeAllUserSessions(User user) {
        if (user == null || user.getId() == null)
            return;
        user.setTokenVersion(user.getTokenVersion() + 1);
        user.setToken(null);
        user.setTokenExpiresAt(null);
        userRepository.save(user);
        sessionTokenService.revokeAllForUser(user.getId());
    }

    public boolean hasPublishedFreePage(Long userId) {
        if (userId == null)
            return false;
        Optional<CrewMember> crewOpt = crewMemberRepository.findByUserId(userId);
        if (crewOpt.isPresent() && crewOpt.get().isRegistered()) {
            return true;
        }
        Optional<StudioProfile> profileOpt = studioProfileRepository.findByUserId(userId);
        return profileOpt.isPresent() && profileOpt.get().isPublishInDiscover();
    }

    public Map<String, Object> toUserDto(User user) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", user.getId());
        dto.put("name", user.getName() != null ? user.getName() : "");
        dto.put("email", user.getEmail() != null ? user.getEmail() : "");
        dto.put("phone", user.getPhone() != null ? user.getPhone() : "");
        dto.put("bio", user.getBio() != null ? user.getBio() : "");
        dto.put("location", user.getLocation() != null ? user.getLocation() : "");
        dto.put("languages", user.getLanguages() != null ? user.getLanguages() : "");
        dto.put("role", user.getRole() != null ? user.getRole() : "Creator");
        dto.put("department", user.getDepartment() != null ? user.getDepartment() : "Direction");
        dto.put("avatarUrl", user.getAvatarUrl() != null ? user.getAvatarUrl() : "");
        boolean hasFreePage = hasPublishedFreePage(user.getId());
        dto.put("hasFreePage", hasFreePage);
        dto.put("admin", user.isAdmin());
        dto.put("roleType", user.getRoleType());
        dto.put("mfaEnabled", user.isMfaEnabled());
        dto.put("welcomeEmailSent", user.isWelcomeEmailSent());
        dto.put("welcomeEmailSentAt",
                user.getWelcomeEmailSentAt() != null ? user.getWelcomeEmailSentAt().toString() : null);
        dto.put("accountStatus", user.getAccountStatus());
        PrivacyConsentService.ConsentEvaluation consent = privacyConsentService.evaluateUserConsent(user.getId());
        dto.put("consentRequired", consent.consentRequired());
        dto.put("consentStatus", consent.consentStatus());
        dto.put("currentPrivacyPolicyVersion", consent.currentPrivacyPolicyVersion());
        dto.put("currentTermsVersion", consent.currentTermsVersion());
        dto.put("acceptedPrivacyPolicyVersion", consent.acceptedPrivacyPolicyVersion());
        dto.put("acceptedTermsVersion", consent.acceptedTermsVersion());
        dto.put("consentTimestamp", consent.consentTimestamp() != null ? consent.consentTimestamp().toString() : null);
        dto.put("policyUpdateSummary", consent.policyUpdateSummary());
        studioProfileRepository.findByUserId(user.getId()).ifPresent(p -> {
            dto.put("freePageLink", p.getPageLink() != null ? p.getPageLink() : "");
        });
        return dto;
    }

    public boolean isAdmin(User user) {
        return user != null && user.isAdmin();
    }

    public ResponseEntity<Map<String, Object>> authorizeAdminPrincipal(String authHeader, HttpServletRequest request) {
        AuthenticatedPrincipal principal = authenticatePrincipal(authHeader, request);
        if (principal == null) {
            return unauthorized();
        }
        User user = principal.user();
        if (!isAdmin(user)) {
            securityMonitorService.recordEvent(
                    "ADMIN_ACCESS_DENIED",
                    "WARN",
                    user.getId(),
                    resolveClientIp(request),
                    request != null ? request.getRequestURI() : "/api/admin",
                    "Non-admin user attempted to access admin endpoint");
            return forbidden("Administrator access is required for this section.");
        }
        if (adminMfaRequired && (!user.isMfaEnabled() || !principal.mfaVerified() || principal.mfaRestricted())) {
            securityMonitorService.recordEvent(
                    "ADMIN_MFA_REQUIRED",
                    "WARN",
                    user.getId(),
                    resolveClientIp(request),
                    request != null ? request.getRequestURI() : "/api/admin",
                    "Admin endpoint access blocked pending MFA enrollment or verification");
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "success", false,
                    "mfaSetupRequired", !user.isMfaEnabled(),
                    "mfaRequired", user.isMfaEnabled(),
                    "error",
                    "Administrator multi-factor authentication (MFA) is required before accessing admin endpoints."));
        }
        return null;
    }

    public ResponseEntity<Map<String, Object>> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("success", false, "error", "Authentication required. Please sign in again."));
    }

    public ResponseEntity<Map<String, Object>> forbidden(String message) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("success", false, "error",
                        message != null ? message : "You do not have permission to modify this resource."));
    }
}
