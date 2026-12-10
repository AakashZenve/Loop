# 11. Security Monitoring Dashboard & Alerting Specification

## 1. Centralized Application Security Telemetry
- **Service**: [SecurityMonitorService.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/service/SecurityMonitorService.java)
- **Persistence**: `security_audit_logs` table ([SecurityAuditLog.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/model/SecurityAuditLog.java)) + `SECURITY_AUDIT` logger.
- **PII & Secret Redaction**: Emails masked (`a***@domain.com`), phones masked (`+91****3210`), and tokens/secrets scrubbed via `maskSensitiveText`. Passwords, OTPs, payment secrets, and session tokens are never logged.

## 2. Monitored Security Event Types
- `AUTH_LOGIN_FAILURE`, `AUTH_LOCKOUT`, `AUTH_MFA_FAILURE`, `AUTH_TOKEN_REUSE_DETECTED`, `AUTH_PASSWORD_CHANGED`, `AUTH_PASSWORD_RESET`
- `OTP_SENT`, `OTP_RATE_LIMITED`, `OTP_VERIFY_FAILURE`, `OTP_LOCKOUT`
- `PAYMENT_VERIFIED`, `PAYMENT_SIGNATURE_INVALID`, `PAYMENT_WEBHOOK_INVALID`, `PAYMENT_REPLAY_DETECTED`, `PAYMENT_AMOUNT_MISMATCH`
- `WAF_BLOCKED_REQUEST`, `RATE_LIMIT_EXCEEDED`, `CSRF_VALIDATION_FAILED`, `ADMIN_ACCESS_DENIED`, `ADMIN_MFA_REQUIRED`, `IDOR_ATTEMPT`

## 3. Prometheus Alerts & Grafana Dashboard
- **Prometheus Rules** ([alerts.yml](file:///c:/Users/hp/Downloads/loopiaz/infra/prometheus/alerts.yml)):
  - `AuthBruteForceSpike` (Critical: >20 auth/MFA failures or lockouts in 5m)
  - `OtpAbuseSpike` (Warning: >15 OTP rate-limits/lockouts/failures in 5m)
  - `PaymentOrWebhookTampering` (Critical: >0 invalid payment/webhook signatures or replays)
  - `WafOrAdminUnauthorizedSpike` (Critical: >10 WAF/CSRF/IDOR/admin-denied events in 5m)
- **Grafana Panels** ([loopiaz-overview.json](file:///c:/Users/hp/Downloads/loopiaz/infra/grafana/dashboards/loopiaz-overview.json)):
  - Panel 6: `Security Events Rate (Auth / OTP / WAF / Payment)`
  - Panel 7: `Critical Security Alerts (5m Increase)`
- **In-App Admin Security Console**: [AdminDashboardPage.jsx](file:///c:/Users/hp/Downloads/loopiaz/frontend/src/components/AdminDashboardPage.jsx) (`Security Monitor` tab -> `GET /api/admin/security/overview`, MFA-protected).
