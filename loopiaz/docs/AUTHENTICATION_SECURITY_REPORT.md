# 6. Authentication & Authorization Security Report

## 1. Password Security & Brute-Force Protection
- **BCrypt Strength 12**: [AuthService.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/service/AuthService.java) uses `BCryptPasswordEncoder(12)`. Legacy plaintext password fallback is disabled (`loopiaz.auth.allow-legacy-plaintext=false`).
- **Password Policy**: Enforces minimum 8 characters (max 128), requires letters plus at least one digit/symbol, and blocks common weak passwords on registration, password change, and password reset.
- **Account Lockout**: Tracks `failedLoginAttempts` and `lockedUntil` on `User` (5 failures lock account for 15 minutes with `429` response and `AUTH_LOCKOUT` audit event).

## 2. Session Architecture, Refresh Rotation & Cookies
Implemented in [SessionTokenService.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/service/SessionTokenService.java) and [UserSession.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/model/UserSession.java):
- **Short-Lived Access & Rotating Refresh Tokens**: Access tokens expire in 15 minutes (`lpz_at_*`); refresh tokens expire in 14 days (`lpz_rt_*`). Only SHA-256 token hashes are persisted in `user_sessions` and Redis.
- **Refresh-Token Reuse Detection**: `POST /api/auth/refresh` rotates the refresh token within a `familyId`. Presenting a previously rotated or revoked refresh token revokes the entire session family immediately and raises a `CRITICAL` `AUTH_TOKEN_REUSE_DETECTED` alert.
- **HttpOnly Cookie + CSRF Protection**: Browser clients receive `HttpOnly`, `SameSite=Lax|Strict` (`Secure=true` in prod) cookies (`lpz_access`, `lpz_refresh`) and a double-submit `XSRF-TOKEN` cookie validated on mutating cookie-authenticated requests in [SecurityAndRateLimitFilter.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/config/SecurityAndRateLimitFilter.java). Frontend [api.js](file:///c:/Users/hp/Downloads/loopiaz/frontend/src/services/api.js) no longer stores auth tokens in `localStorage`.
- **Session Revocation**: `/api/auth/logout` revokes the session family and clears cookies; `/api/auth/logout-all`, `/api/auth/change-password`, `/api/auth/password-reset/confirm`, and `/api/auth/mfa/enable` increment `user.tokenVersion` and revoke all prior user sessions.

## 3. RBAC & Administrator MFA
- **Admin MFA (RFC 6238 TOTP)**: Implemented via [TotpService.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/service/TotpService.java). When `loopiaz.auth.admin-mfa-required=true`:
  - Admins with MFA enabled receive a 5-minute single-use `mfaChallengeToken` and must complete `POST /api/auth/mfa/verify`.
  - Un-enrolled admins receive a restricted setup-only session (`mfaRestricted=true`) blocked from `/api/admin/**` (`403`) until `/api/auth/mfa/setup` and `/api/auth/mfa/enable` are completed.
- **Resource Ownership & RBAC**: `AuthService.authorizeAdminPrincipal` enforces admin role + MFA verification across [AdminEmailController.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/controller/AdminEmailController.java); all mutating user endpoints enforce ownership (`userId`) checks and IDOR protections.
