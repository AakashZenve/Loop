# 7. Database Security Report

## 1. Network Isolation & Access Control
- **No Public Database Exposure**: In [docker-compose.yml](file:///c:/Users/hp/Downloads/loopiaz/infra/docker-compose.yml), PostgreSQL (`5432`), PgBouncer (`6432`), and Redis (`6379`) publish zero host ports and communicate strictly over the private `loopiaz-net` bridge network.
- **Kubernetes NetworkPolicy**: [network-policy.yaml](file:///c:/Users/hp/Downloads/loopiaz/infra/k8s/network-policy.yaml) restricts backend egress to PostgreSQL (`5432`), PgBouncer (`6432`), Redis (`6379`), and DNS (`53`).
- **H2 Console Locked Down**: Disabled in production ([application-prod.properties](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/resources/application-prod.properties)) and restricted to loopback (`web-allow-others=false`) in [application-local.properties](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/resources/application-local.properties).

## 2. Encryption, Schema Integrity & Query Safety
- **Encryption in Transit**: `application-prod.properties` enforces PostgreSQL `sslmode=${DB_SSL_MODE:require}` and supports `REDIS_SSL_ENABLED`.
- **Schema Governance**: `spring.jpa.hibernate.ddl-auto=validate` in production; Flyway (`V1__init_schema.sql` through [V5__security_hardening.sql](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/resources/db/migration/V5__security_hardening.sql)) manages all migrations deterministically.
- **Parameterized Queries**: All JPA/Spring Data repositories and `JdbcTemplate` queries use parameterized bindings, preventing SQL injection.
- **Credentials & Redis Auth**: Removed all hardcoded password fallbacks (`change_me_in_prod`, `loopiaz_prod_secret`, `Vasanth@zenve`); Redis enforces `--requirepass`.

## 3. Audit Logging, Masking & Encrypted Backups
- **Security Audit Table**: `security_audit_logs` records authentication, OTP, payment, WAF, and authorization events with PII masking (`SecurityMonitorService.maskEmail`, `maskSensitiveText`) so raw passwords, OTPs, tokens, and secrets are never persisted.
- **Encrypted Backups**: [backup-db.sh](file:///c:/Users/hp/Downloads/loopiaz/infra/scripts/backup-db.sh) streams `pg_dump` through `gzip -9` and AES-256 `gpg --symmetric` encryption (`chmod 600`), then verifies decryption + gzip integrity.
- **Backup Restoration Test Procedure**:
  `gpg --batch --passphrase-fd 3 --decrypt loopiaz_<ts>.sql.gz.gpg 3<<<"$BACKUP_ENCRYPTION_PASSPHRASE" | gunzip | psql -h <staging-db> -U loopiaz -d loopiaz_restore_test`
