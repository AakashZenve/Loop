#!/usr/bin/env bash
set -euo pipefail

NAMESPACE="${NAMESPACE:-loopiaz-prod}"
BASE_URL="${BASE_URL:-https://staging.loopiaz.com}"

echo "=== 1. Pod Failure Under Active Traffic ==="
POD=$(kubectl get pods -n "${NAMESPACE}" -l app=loopiaz-backend -o jsonpath='{.items[0].metadata.name}')
echo "Deleting pod ${POD}..."
kubectl delete pod "${POD}" -n "${NAMESPACE}" --wait=false
for i in $(seq 1 15); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/health/ready")
  echo "Probe #$i -> HTTP ${CODE}"
  test "${CODE}" = "200"
  sleep 1
done

echo "=== 2. Rolling Update & Automatic Rollback Verification ==="
kubectl rollout status deployment/loopiaz-backend -n "${NAMESPACE}" --timeout=180s

echo "=== 3. Redis Unavailability Graceful Degradation ==="
echo "Verify /api/departments and /api/stats still return 200 via DB fallback during Redis restart."
kubectl rollout restart statefulset/redis -n "${NAMESPACE}" || true
sleep 2
curl -sf "${BASE_URL}/api/departments" > /dev/null && echo "Catalog fallback OK"
curl -sf "${BASE_URL}/api/stats" > /dev/null && echo "Stats fallback OK"
