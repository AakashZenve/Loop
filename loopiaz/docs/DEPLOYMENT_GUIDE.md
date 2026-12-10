# 13. Production Security Deployment Documentation

## 1. Pre-Deployment Requirements
1. **Take Encrypted Database Backup**:
   ```bash
   export BACKUP_ENCRYPTION_PASSPHRASE="<vault-passphrase>"
   bash infra/scripts/backup-db.sh
   ```
2. **Rotate Exposed/Default Credentials**:
   - Rotate cPanel SMTP password (`LOOPIAZ_SMTP_PASSWORD`), PostgreSQL (`DB_PASSWORD`), Redis (`REDIS_PASSWORD`), Grafana (`GRAFANA_PASSWORD`), HAProxy stats (`HAPROXY_STATS_PASSWORD`), and generate a 32-byte random `OTP_HMAC_SECRET`.
   - Configure production-only Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` or `TWILIO_FROM_NUMBER`) and Razorpay (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`).
   - Verify `PAYMENTS_ALLOW_FREE_BETA=false`, `AUTH_COOKIE_SECURE=true`, `AUTH_ADMIN_MFA_REQUIRED=true`, `JPA_DDL_AUTO=validate`.
3. **Deploy to Staging First**:
   - Validate Flyway migration `V5__security_hardening.sql` on staging PostgreSQL.
   - Test Razorpay checkout order + signature verification + webhook delivery in Razorpay Test mode.
   - Test Twilio OTP SMS delivery, 30s cooldown, 5-attempt lockout, and Admin TOTP MFA enrollment/verification.
   - Review NGINX WAF logs (`/var/log/nginx/error.log`, `access.log`) and Prometheus/Grafana alerts.

## 2. Production Rollout (Docker Compose / Kubernetes)
- **Kubernetes**:
  1. Populate `loopiaz-backend-secrets` from vault using [secret.example.yaml](file:///c:/Users/hp/Downloads/loopiaz/infra/k8s/secret.example.yaml).
  2. Apply `namespace.yaml`, `configmap.yaml`, `network-policy.yaml`, `backend-deployment.yaml`, `backend-hpa.yaml`, `backend-pdb.yaml`, and `frontend-and-ingress.yaml`.
  3. Confirm readiness: `kubectl rollout status deployment/loopiaz-backend -n loopiaz-prod`.
- **Docker Compose**:
  1. Export all required secrets (`DB_PASSWORD`, `REDIS_PASSWORD`, `OTP_HMAC_SECRET`, `GRAFANA_PASSWORD`, `RAZORPAY_*`, `TWILIO_*`).
  2. `docker compose -f infra/docker-compose.yml up -d --build`.

## 3. Rollback Procedure
- **Kubernetes**: `kubectl rollout undo deployment/loopiaz-backend -n loopiaz-prod` (auto-triggered on readiness failure in [ci-cd-production.yml](file:///c:/Users/hp/Downloads/loopiaz/.github/workflows/ci-cd-production.yml)).
- **Database Restore**: Decrypt the verified backup and restore into PostgreSQL (`gpg --decrypt ... | gunzip | psql ...`). Do not disable security controls to bypass failures.
