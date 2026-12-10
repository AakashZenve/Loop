# Penetration Testing & Security Verification Report — Loopiaz

**Date:** 2026-12-01  
**Target Scope:** Loopiaz Backend (`backend/`), Frontend (`frontend/`), Infrastructure Templates (`infra/`)  
**Execution Environment:** Offline Windows Sandbox (Java 21.0.12.1 / Spring Boot 3.3.5 `MockMvc` + H2 in-memory DB, Vite 6.4.6 production bundler, mocked external Twilio/Razorpay HTTP transports)

---

## 1. Executive Summary

Automated application-layer penetration tests (`SecurityHardeningTests`, `PhoneAuthIntegrationTest`, `EmailAndSupportIntegrationTest`, `StudioIntegrationTest`, `PublicProfileControllerTest`, `ProductionReadinessTests`, `DotEnvEnvironmentPostProcessorTest`, `EmailTransportServiceTest`, `TwilioOtpServiceTest`) were executed against the hardened Spring Boot backend immediately after final backend edits:

- **Backend Security & Regression Suite (`mvn test -o`):** **29 tests run, 0 failures, 0 errors, 0 skipped** across **9 test classes** (Total time: `01:31 min`).
- **Frontend Production Bundle (`npm run build`):** Exited with **code 0** (`2169` modules transformed, built in `11.15s`).
- **Browser Storage & DOM XSS Sinks (`frontend/src`):** Static scan confirmed `0` `localStorage.setItem` / `getItem`, `0` `sessionStorage`, and `0` `dangerouslySetInnerHTML` usages in `frontend/src`.

> **Environment Note (DAST / Network Scanning):** Interactive network/scanner tools (`OWASP ZAP`, `Burp Suite`, `Nmap`, live `Trivy` container scans, and `Gitleaks` full git history scans) require live network access or staging containers and were not executed against a running remote server from this offline sandbox. CI/CD gates for `Gitleaks`, `Trivy`, and `npm audit` plus staging validation steps are wired for execution prior to production DNS cutover.

---

## 2. Attack Vector Verification Matrix (All 15 Required Vectors)

| # | Attack Category | Tested Vector / Exploit Attempt | Expected / Observed Outcome | Verification Source |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **SQL Injection** | `GET /api/crew?query=1 UNION SELECT password FROM users` | **Blocked (`403 Forbidden`)** at WAF filter + JPA parameterized queries | `SecurityHardeningTests.wafBlocksSqlInjectionXssPathTraversalAndMethodBypass` |
| 2 | **XSS (Reflected & Stored)** | `GET /api/films?search=<script>alert(1)</script>`; stored `watchLink: "javascript:alert(1)"` in `PUT /api/studio/profile`; frontend `toSafeHttpUrl()` guard | Query blocked (`403 Forbidden`); dangerous `javascript:` URI stripped (`""`) on backend and blocked on frontend render | `SecurityHardeningTests`, `StudioController`, `urlSecurity.js`, `MyStudioPage.jsx`, `ProductionWorkspacePage.jsx` |
| 3 | **CSRF** | `POST /api/projects` authenticated via `HttpOnly` `lpz_access` cookie without matching `X-CSRF-TOKEN` header | **Rejected (`403 Forbidden`)**; request with matching `X-CSRF-TOKEN` succeeds (`201 Created`) | `SecurityHardeningTests.cookieAuthEnforcesCsrfAndRefreshRotationDetectsTokenReuse` |
| 4 | **Authentication Bypass** | Weak passwords (`1234`, `password123`); unauthenticated access to protected APIs; reused rotated refresh token; revoked pre-password-change JWT | Weak passwords (`400 Bad Request`); unauthenticated/revoked (`401 Unauthorized`); refresh replay revokes entire token family | `SecurityHardeningTests` |
| 5 | **Authorization Bypass (RBAC)** | Standard authenticated user requesting `GET /api/admin/security/overview`; admin user prior to TOTP MFA enrollment/verification | **Blocked (`403 Forbidden`)** until `ADMIN` role + TOTP MFA challenge verified | `SecurityHardeningTests.adminMfaEnrollmentChallengeAndRbacEnforcement` |
| 6 | **IDOR** | User B submits `POST /api/briefs` referencing User A's `projectId` | **Blocked (`403 Forbidden`)** via ownership check | `SecurityHardeningTests.crewPiiHiddenIdorBlockedOtpAbuseBlockedAndXssUrlSanitized` |
| 7 | **Brute-Force Attacks** | 5 consecutive wrong password logins on `POST /api/auth/login` | Locked out on 6th attempt even with valid password (**`429 Too Many Requests`**) | `SecurityHardeningTests.passwordPolicyLockoutAndPasswordChangeSessionRevocation` |
| 8 | **OTP Abuse** | Short 4-digit OTP (`1234`) submitted; 5 invalid OTP verification attempts on `POST /api/auth/phone/register`; OTP leakage checks | 4-digit OTP rejected (`400`); locked on 5th failed attempt (`429`); no `devOtp`/`devOtpHint` leaked | `SecurityHardeningTests`, `PhoneAuthIntegrationTest`, `TwilioOtpServiceTest` |
| 9 | **Payment Signature Manipulation** | Direct plan activation via `POST /api/plans/request` without Razorpay; tampered `razorpay_signature` (`0000deadbeef`) on `POST /api/payments/razorpay/verify` | Direct paid bypass rejected (`402 Payment Required`); tampered signature rejected (`400 Bad Request`); valid HMAC + gateway capture activates plan | `SecurityHardeningTests.razorpayOrderSignatureWebhookReplayAndSecretProtection` |
| 10 | **Webhook Forgery & Replay** | `POST /api/payments/razorpay/webhook` with forged `X-Razorpay-Signature`; valid signed webhook replayed with duplicate `X-Razorpay-Event-Id: evt_1` | Forged webhook rejected (**`401 Unauthorized`**); valid webhook processed once and deduplicated (`duplicate: true`) | `SecurityHardeningTests.razorpayOrderSignatureWebhookReplayAndSecretProtection` |
| 11 | **API Key & PII Exposure** | `GET /api/payments/config` inspected for `keySecret`/`webhookSecret`; `GET /api/crew` inspected for `email`/`phone`; source scan for legacy hardcoded defaults | `keySecret`/`webhookSecret` absent; `email`/`phone` omitted from public `/api/crew`; zero legacy hardcoded secret matches in source | `SecurityHardeningTests`, PowerShell `Select-String` secret scan |
| 12 | **Session Hijacking / Fixation** | Cookie attributes (`HttpOnly` on `lpz_access`/`lpz_refresh`); refresh token replay after rotation; password change session revocation | Cookies `HttpOnly`; refresh replay invalidates family (`401`); old Bearer token rejected (`401`) after `/change-password` | `SecurityHardeningTests` |
| 13 | **File Upload & Path Traversal** | Path traversal `GET /api/profiles/..%2f..%2fetc%2fpasswd` | **Blocked (`403 Forbidden`)** at filter layer; NGINX `/uploads/` config disables script execution | `SecurityHardeningTests`, `infra/nginx/waf-rules.conf` |
| 14 | **Rate-Limit Bypass & Origin Spoofing** | Untrusted `Origin: https://evil.example.com` on `/api/support/config`; HTTP `TRACE /api/health` | Untrusted CORS blocked (**`403 Forbidden`**, no `Access-Control-Allow-Origin` header); `TRACE` rejected (**`405 Method Not Allowed`**) | `SecurityHardeningTests`, `ProductionReadinessTests` |
| 15 | **Server & Frontend Misconfiguration** | Security audit across `application*.properties`, `frontend/dev-server.js`, NGINX/HAProxy/Docker configs | Error stacktraces/messages hidden; H2 remote web access disabled; strict headers/CSP configured | Static config inspection & `ProductionReadinessTests` |

---

## 3. Observed Suite Breakdown (`mvn test -o`)

| Test Class | Tests Run | Failures | Errors | Skipped | Time Elapsed |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `com.loopiaz.config.DotEnvEnvironmentPostProcessorTest` | 1 | 0 | 0 | 0 | 0.589 s |
| `com.loopiaz.EmailAndSupportIntegrationTest` | 3 | 0 | 0 | 0 | 33.18 s |
| `com.loopiaz.PhoneAuthIntegrationTest` | 2 | 0 | 0 | 0 | 10.29 s |
| `com.loopiaz.ProductionReadinessTests` | 4 | 0 | 0 | 0 | 9.865 s |
| `com.loopiaz.PublicProfileControllerTest` | 2 | 0 | 0 | 0 | 6.970 s |
| `com.loopiaz.SecurityHardeningTests` | 6 | 0 | 0 | 0 | 13.60 s |
| `com.loopiaz.service.EmailTransportServiceTest` | 4 | 0 | 0 | 0 | 0.116 s |
| `com.loopiaz.service.TwilioOtpServiceTest` | 2 | 0 | 0 | 0 | 0.019 s |
| `com.loopiaz.StudioIntegrationTest` | 5 | 0 | 0 | 0 | 8.264 s |
| **Total** | **29** | **0** | **0** | **0** | **01:31 min** |

---

## 4. Remaining Staging Verification Actions

Before production launch on live infrastructure, run against the staging environment:
1. OWASP ZAP baseline & active API scan (`zap-full-scan.py`) against staging NGINX ingress.
2. Nmap port and TLS cipher verification (`nmap -sV --script ssl-enum-ciphers`) confirming only ports `80`/`443` are externally exposed and only TLS 1.2/1.3 AEAD ciphers are negotiated.
3. Container & SCA scans (`trivy image`, `npm audit`, Git history `gitleaks detect`) on CI runners with network access.
4. Standalone root `index.html` note: the repository root contains a legacy standalone demo `index.html`; ensure production hosting deploys exclusively from `frontend/dist` (`frontend/Dockerfile`) and never serves root `index.html`.
