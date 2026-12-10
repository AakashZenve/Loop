# 5. OTP Security Report

## 1. Cryptographic & Storage Hardening
Implemented in [TwilioOtpService.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/service/TwilioOtpService.java):
- **CSPRNG Generation**: Generates 6-digit numeric OTPs via `java.security.SecureRandom`.
- **Strict 6–8 Digit Enforcement**: `OTP_PATTERN = ^[0-9]{6,8}$` rejects shorter codes.
- **Keyed HMAC-SHA256 Storage**: OTPs are never stored in plaintext or unsalted SHA-256. Stored challenge digests are computed as `HMAC-SHA256(OTP_HMAC_SECRET, purpose + ":" + normalizedPhone + ":" + otp)`, binding each OTP to the exact phone number and transaction purpose (`login`, `register`, `password_reset`, `auto`). Startup fails fast in `prod` if `OTP_HMAC_SECRET` is missing.
- **Zero OTP Exposure**: Removed `devOtp` from `SendOtpResult` and HTTP responses, removed plaintext OTP console/application logging, and removed `devOtpHint` from [SignInPage.jsx](file:///c:/Users/hp/Downloads/loopiaz/frontend/src/components/SignInPage.jsx).

## 2. Anti-Abuse, Rate Limiting & Enumeration Prevention
- **Expiration & One-Time Use**: Default TTL 300s (5 minutes); verified OTPs are deleted immediately upon first successful verification; issuing a new OTP overwrites and invalidates any previous challenge.
- **Attempt Limit & Lockout**: Maximum 5 verification attempts per OTP; on reaching 5 failures, the OTP is purged and a 15-minute temporary lockout block (`loopiaz:otp:block:*`) is enforced.
- **SMS Pumping & Multi-Signal Throttling**:
  - 30-second resend cooldown per phone.
  - Hourly per-IP OTP cap (`OTP_IP_HOURLY_LIMIT`, default 15/hr) using trusted client IP via `RequestIpResolver`.
  - Daily per-phone OTP cap (`OTP_PHONE_DAILY_LIMIT`, default 10/day).
  - Hourly per-device signal cap (`X-Device-Id` / `User-Agent`).
- **Anti-Enumeration**: `POST /api/auth/phone/send-otp` in [AuthController.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/controller/AuthController.java) returns a uniform response (`"Verification code sent to ..."`) without disclosing `accountExists`, `needsRegistration`, `alreadyExists`, or `normalizedPhone`. `verify-login` verifies the OTP before checking account linkage.
