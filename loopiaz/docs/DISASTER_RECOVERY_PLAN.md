# Loopiaz Disaster Recovery Plan

## 1. Recovery Objectives
- **RTO (Recovery Time Objective)**: < 5 minutes for automated pod/AZ failover; < 15 minutes for database primary promotion.
- **RPO (Recovery Point Objective)**: < 5 minutes (PostgreSQL WAL streaming replication + automated daily/hourly `pg_dump` backups).

## 2. Failure Scenarios & Automated Mitigations
1. **Backend Pod Crash / OOM**:
   - Kubernetes `livenessProbe` (`/api/health/live`) restarts unhealthy containers; `readinessProbe` (`/api/health/ready`) removes pods from Service endpoints before traffic is routed.
   - `PodDisruptionBudget` (`minAvailable: 75%`) prevents simultaneous voluntary evictions.
2. **Availability Zone Outage**:
   - `topologySpreadConstraints` (`maxSkew: 1` on `topology.kubernetes.io/zone`) distributes pods across multiple AZs.
3. **Redis Unavailability**:
   - [CacheConfig.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/config/CacheConfig.java), [SessionTokenService.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/service/SessionTokenService.java), and [SecurityAndRateLimitFilter.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/config/SecurityAndRateLimitFilter.java) catch Redis exceptions and degrade gracefully to PostgreSQL + bounded local L1 caches without returning HTTP 500.
4. **Database Backup & Restore**:
   - Run [backup-db.sh](file:///d:/projects/loopiaz/infra/scripts/backup-db.sh) on cron (`0 */6 * * *`) with 14-day retention and gzip integrity verification.
   - Restore: `gunzip -c loopiaz_<timestamp>.sql.gz | psql -U loopiaz -d loopiaz`.
