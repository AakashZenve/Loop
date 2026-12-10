package com.loopiaz.service;

import com.loopiaz.model.SecurityAuditLog;
import com.loopiaz.repository.SecurityAuditLogRepository;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Centralized security event auditing, anomaly metrics (Prometheus), and
 * PII-safe logging.
 * Never logs passwords, OTPs, payment secrets, or bearer/session tokens.
 */
@Service
public class SecurityMonitorService {

    private static final Logger secLog = LoggerFactory.getLogger("SECURITY_AUDIT");
    private static final int MAX_RECENT_CACHE = 500;

    private final SecurityAuditLogRepository auditLogRepository;
    private final MeterRegistry meterRegistry;
    private final Deque<SecurityAuditLog> recentEvents = new ConcurrentLinkedDeque<>();
    private final Map<String, Counter> counters = new ConcurrentHashMap<>();

    public SecurityMonitorService(
            @Autowired(required = false) SecurityAuditLogRepository auditLogRepository,
            @Autowired(required = false) MeterRegistry meterRegistry) {
        this.auditLogRepository = auditLogRepository;
        this.meterRegistry = meterRegistry;
    }

    public void recordEvent(
            String eventType,
            String severity,
            Long userId,
            String clientIp,
            String target,
            String details) {
        String safeType = sanitizeShort(eventType, "UNKNOWN", 80);
        String safeSeverity = sanitizeShort(severity, "INFO", 20);
        String safeIp = sanitizeShort(clientIp, "unknown", 64);
        String safeTarget = maskSensitiveText(sanitizeShort(target, "", 255));
        String safeDetails = maskSensitiveText(sanitizeShort(details, "", 1000));

        incrementCounter(safeType, safeSeverity);

        if ("CRITICAL".equalsIgnoreCase(safeSeverity)) {
            secLog.error("SECURITY_EVENT type={} severity={} userId={} ip={} target={} details={}",
                    safeType, safeSeverity, userId, safeIp, safeTarget, safeDetails);
        } else if ("WARN".equalsIgnoreCase(safeSeverity)) {
            secLog.warn("SECURITY_EVENT type={} severity={} userId={} ip={} target={} details={}",
                    safeType, safeSeverity, userId, safeIp, safeTarget, safeDetails);
        } else {
            secLog.info("SECURITY_EVENT type={} severity={} userId={} ip={} target={} details={}",
                    safeType, safeSeverity, userId, safeIp, safeTarget, safeDetails);
        }

        SecurityAuditLog entry = new SecurityAuditLog();
        entry.setEventType(safeType);
        entry.setSeverity(safeSeverity);
        entry.setUserId(userId);
        entry.setClientIp(safeIp);
        entry.setTarget(safeTarget);
        entry.setDetails(safeDetails);
        entry.setCreatedAt(Instant.now());

        recentEvents.addFirst(entry);
        while (recentEvents.size() > MAX_RECENT_CACHE) {
            recentEvents.pollLast();
        }

        if (auditLogRepository != null) {
            try {
                auditLogRepository.save(entry);
            } catch (Exception ex) {
                secLog.warn("Failed to persist security audit log entry for {}: {}", safeType, ex.getMessage());
            }
        }
    }

    public List<Map<String, Object>> getRecentEvents(int limit) {
        int safeLimit = Math.min(200, Math.max(1, limit));
        List<SecurityAuditLog> source;
        if (auditLogRepository != null) {
            source = auditLogRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, safeLimit));
        } else {
            source = recentEvents.stream().limit(safeLimit).toList();
        }
        return source.stream().map(e -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", e.getId());
            m.put("eventType", e.getEventType());
            m.put("severity", e.getSeverity());
            m.put("userId", e.getUserId());
            m.put("clientIp", e.getClientIp());
            m.put("target", e.getTarget());
            m.put("details", e.getDetails());
            m.put("createdAt", e.getCreatedAt() != null ? e.getCreatedAt().toString() : null);
            return m;
        }).toList();
    }

    public Map<String, Object> getSecuritySummaryLast24h() {
        Instant since = Instant.now().minus(24, ChronoUnit.HOURS);
        Map<String, Object> summary = new LinkedHashMap<>();
        if (auditLogRepository != null) {
            summary.put("criticalEvents24h", auditLogRepository.countBySeverityAndCreatedAtAfter("CRITICAL", since));
            summary.put("warnEvents24h", auditLogRepository.countBySeverityAndCreatedAtAfter("WARN", since));
            summary.put("authFailures24h",
                    auditLogRepository.countByEventTypeAndCreatedAtAfter("AUTH_LOGIN_FAILURE", since));
            summary.put("otpAbuseBlocks24h",
                    auditLogRepository.countByEventTypeAndCreatedAtAfter("OTP_RATE_LIMITED", since));
            summary.put("paymentFailures24h",
                    auditLogRepository.countByEventTypeAndCreatedAtAfter("PAYMENT_SIGNATURE_INVALID", since));
            summary.put("webhookFailures24h",
                    auditLogRepository.countByEventTypeAndCreatedAtAfter("PAYMENT_WEBHOOK_INVALID", since));
            summary.put("rateLimitBlocks24h",
                    auditLogRepository.countByEventTypeAndCreatedAtAfter("RATE_LIMIT_EXCEEDED", since));
            summary.put("wafBlocks24h",
                    auditLogRepository.countByEventTypeAndCreatedAtAfter("WAF_BLOCKED_REQUEST", since));
        } else {
            summary.put("recentCachedCount", recentEvents.size());
        }
        return summary;
    }

    public static String maskEmail(String email) {
        if (email == null || email.isBlank())
            return "";
        int at = email.indexOf('@');
        if (at <= 1)
            return "***";
        return email.charAt(0) + "***" + email.substring(at);
    }

    public static String maskSensitiveText(String input) {
        if (input == null || input.isEmpty())
            return "";
        String masked = input
                .replaceAll("(?i)(password|secret|token|otp|signature|authorization)=([^\\s,;]+)", "$1=[REDACTED]")
                .replaceAll("lpz_(at|rt|auth)_[A-Za-z0-9_-]+", "[REDACTED_TOKEN]");
        return masked;
    }

    private void incrementCounter(String eventType, String severity) {
        if (meterRegistry == null)
            return;
        String key = eventType + "|" + severity;
        Counter counter = counters.computeIfAbsent(key, k -> Counter.builder("loopiaz_security_events_total")
                .description("Count of security audit events by type and severity")
                .tag("event_type", eventType)
                .tag("severity", severity)
                .register(meterRegistry));
        counter.increment();
    }

    private String sanitizeShort(String val, String fallback, int maxLen) {
        if (val == null || val.isBlank())
            return fallback;
        String clean = val.replaceAll("[\\r\\n\\u0000]", " ").trim();
        return clean.length() > maxLen ? clean.substring(0, maxLen) : clean;
    }
}
