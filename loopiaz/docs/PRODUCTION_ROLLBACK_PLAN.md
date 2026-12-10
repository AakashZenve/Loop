# Loopiaz Production Rollback Plan

## 1. Automated Rollback Triggers
- **CI/CD & Deploy Scripts**: Both [ci-cd-production.yml](file:///d:/projects/loopiaz/.github/workflows/ci-cd-production.yml) and [deploy.sh](file:///d:/projects/loopiaz/infra/scripts/deploy.sh) / [deploy.ps1](file:///d:/projects/loopiaz/infra/scripts/deploy.ps1) automatically execute `kubectl rollout undo deployment/loopiaz-backend -n loopiaz-prod` if `kubectl rollout status` times out or the post-deploy `/api/health/ready` smoke check fails.

## 2. Manual Emergency Rollback Commands
1. **Application Rollback (Zero-Downtime)**:
   ```bash
   kubectl rollout undo deployment/loopiaz-backend -n loopiaz-prod
   kubectl rollout status deployment/loopiaz-backend -n loopiaz-prod --timeout=180s
   ```
2. **Frontend Rollback**:
   ```bash
   kubectl rollout undo deployment/loopiaz-frontend -n loopiaz-prod
   ```
3. **Database Restore (Only if a destructive schema/data issue occurred)**:
   ```bash
   gunzip -c /var/backups/loopiaz/loopiaz_<timestamp>.sql.gz | psql "$DB_URL"
   ```
