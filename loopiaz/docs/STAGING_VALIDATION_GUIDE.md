# Loopiaz Staging Validation Guide

## 1. Automated Deployment
- **Linux/macOS**: `./infra/scripts/deploy.sh k8s-staging`
- **Windows PowerShell**: `.\infra\scripts\deploy.ps1 -Target k8s-staging`
- **Docker Compose**: `./infra/scripts/deploy.sh compose`

## 2. Database & Migration Verification
1. Verify Flyway migrations (`V1__init_schema.sql`, `V2__performance_indexes.sql`, `V3__trigram_search_indexes.sql`) applied cleanly:
   `SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank;`
2. Run SQL `EXPLAIN ANALYZE` audit against 300k-row staging data:
   `psql "$DB_URL" -f infra/scripts/explain-analyze-audit.sql`

## 3. Distributed Load & Failure Testing
1. Apply k6 script ConfigMap & run distributed 20-pod load test:
   `kubectl create configmap loopiaz-k6-scripts --from-file=load-tests/k6/distributed-300k-suite.js -n loopiaz-loadtest --dry-run=client -o yaml | kubectl apply -f -`
   `kubectl apply -f infra/k8s/k6-distributed-job.yaml`
2. Run chaos/failover verification under active load:
   `./infra/scripts/chaos-failure-tests.sh`
