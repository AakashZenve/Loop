# Loopiaz Go-Live Checklist

- [x] **Code & Build**: `mvn test` (9/9 passing) and `npm run build` verified locally.
- [x] **Secrets Externalized**: Zero hardcoded production credentials; Kubernetes Secret template in [secret.example.yaml](file:///d:/projects/loopiaz/infra/k8s/secret.example.yaml).
- [x] **Kubernetes Multi-AZ & Security**: `topologySpreadConstraints`, `PodDisruptionBudget` (`minAvailable: 75%`), `NetworkPolicy`, non-root `SecurityContext`, and HPA (`4–60` pods) configured.
- [ ] **Staging Secrets & TLS**: Populate `loopiaz-backend-secrets` and `loopiaz-tls-cert` in staging/prod namespaces.
- [ ] **Flyway & SQL Audit**: Run `psql -f infra/scripts/explain-analyze-audit.sql` on 300k-row staging DB and confirm zero sequential scans on hot paths.
- [ ] **Distributed k6 Validation**: Execute `kubectl apply -f infra/k8s/k6-distributed-job.yaml` progressively from 1k to 300k concurrent users.
- [ ] **Chaos & Failover Verification**: Run [chaos-failure-tests.sh](file:///d:/projects/loopiaz/infra/scripts/chaos-failure-tests.sh) and verify zero 5xx errors during pod kill and Redis restart.
- [ ] **Backup & Restore Drill**: Run [backup-db.sh](file:///d:/projects/loopiaz/infra/scripts/backup-db.sh) and verify restore into a scratch PostgreSQL instance.
