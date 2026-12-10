# 3. API Key & Secret Protection Report

## 1. Remediations Implemented
- Removed hardcoded SMTP password default (`loopiaz@zenve123`) from [application.properties](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/resources/application.properties).
- Removed hardcoded DB password fallback (`Vasanth@zenve`) from [application-local.properties](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/resources/application-local.properties) and test fixture in [DotEnvEnvironmentPostProcessorTest.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/test/java/com/loopiaz/config/DotEnvEnvironmentPostProcessorTest.java).
- Removed `change_me_in_prod` fallback from [application-prod.properties](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/resources/application-prod.properties); `DB_PASSWORD` and `REDIS_PASSWORD` are now strictly required from environment/vault.
- Removed hardcoded `"password123"` from [DataInitializer.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/data/DataInitializer.java); seeding is disabled in `prod` (`loopiaz.seed.enabled=false`) and uses CSPRNG passwords when no test seed override is set.
- Removed hardcoded `loopiaz_prod_secret` and `admin` defaults from [docker-compose.yml](file:///c:/Users/hp/Downloads/loopiaz/infra/docker-compose.yml).
- Added secret templates for `OTP_HMAC_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `TWILIO_*`, and `LOOPIAZ_SMTP_PASSWORD` in [backend/.env.example](file:///c:/Users/hp/Downloads/loopiaz/backend/.env.example) and [secret.example.yaml](file:///c:/Users/hp/Downloads/loopiaz/infra/k8s/secret.example.yaml).
- Backend-only storage enforced for `TWILIO_AUTH_TOKEN`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `OTP_HMAC_SECRET`, and `LOOPIAZ_SMTP_PASSWORD` — never sent in API responses or frontend bundles.
- Added automated Gitleaks secret scanning to [ci-cd-production.yml](file:///c:/Users/hp/Downloads/loopiaz/.github/workflows/ci-cd-production.yml).

## 2. Git History Cleanup & Credential Rotation Procedure
Because historical commits (`cdfdf3b`, `289d9f3`) contained hardcoded SMTP/DB defaults in `application*.properties`:
1. **Rotate Immediately**: Rotate the cPanel SMTP password for `loopiaz@zenvevet.com`, any local/staging DB passwords, and generate fresh production `OTP_HMAC_SECRET`, `RAZORPAY_*`, and `TWILIO_*` keys.
2. **Rewrite Git History (Maintenance Window)**: Run `git filter-repo` or BFG Repo-Cleaner to scrub historical occurrences from git objects, then `git push --force-with-lease --all` and invalidate developer clones.
3. **Restrict Provider Keys**: Restrict Twilio API keys/IP allowlists and Razorpay webhook secrets separately across development, staging, and production.
