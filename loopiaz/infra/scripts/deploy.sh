#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-compose}" # compose | k8s-staging | k8s-prod
NAMESPACE="${NAMESPACE:-loopiaz-prod}"
HEALTH_URL="${HEALTH_URL:-https://localhost/api/health/ready}"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: Required dependency '$1' is not installed. Aborting safely." >&2
    exit 1
  fi
}

echo "[1/5] Validating environment and dependencies for target '${TARGET}'..."
require_cmd java
require_cmd node
require_cmd npm

if [[ "${TARGET}" == "compose" ]]; then
  require_cmd docker
elif [[ "${TARGET}" == "k8s-staging" || "${TARGET}" == "k8s-prod" ]]; then
  require_cmd kubectl
else
  echo "ERROR: Invalid target '${TARGET}'. Use compose | k8s-staging | k8s-prod." >&2
  exit 1
fi

echo "[2/5] Running backend verification tests..."
(cd backend && ./mvnw test)

echo "[3/5] Building production frontend bundle..."
(cd frontend && npm ci && npm run build)

echo "[4/5] Deploying to ${TARGET}..."
if [[ "${TARGET}" == "compose" ]]; then
  docker compose -f infra/docker-compose.yml up -d --build
else
  kubectl apply -f infra/k8s/namespace.yaml
  kubectl apply -f infra/k8s/configmap.yaml
  kubectl apply -f infra/k8s/network-policy.yaml
  kubectl apply -f infra/k8s/backend-deployment.yaml
  kubectl apply -f infra/k8s/backend-hpa.yaml
  kubectl apply -f infra/k8s/backend-pdb.yaml
  kubectl apply -f infra/k8s/frontend-and-ingress.yaml

  if ! kubectl rollout status deployment/loopiaz-backend -n "${NAMESPACE}" --timeout=300s; then
    echo "Rollout failed! Triggering automatic rollback..." >&2
    kubectl rollout undo deployment/loopiaz-backend -n "${NAMESPACE}"
    exit 1
  fi
fi

echo "[5/5] Running post-deploy smoke test against ${HEALTH_URL}..."
if ! curl -sfk --max-time 10 "${HEALTH_URL}"; then
  echo "Smoke test failed!" >&2
  if [[ "${TARGET}" != "compose" ]]; then
    kubectl rollout undo deployment/loopiaz-backend -n "${NAMESPACE}"
  fi
  exit 1
fi
echo ""
echo "Deployment verified successfully."
