param(
    [ValidateSet("compose", "k8s-staging", "k8s-prod")]
    [string]$Target = "compose",
    [string]$Namespace = "loopiaz-prod",
    [string]$HealthUrl = "https://localhost/api/health/ready"
)

$ErrorActionPreference = "Stop"

function Require-Command($cmd) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        throw "Required dependency '$cmd' is not installed or not in PATH. Aborting safely."
    }
}

Write-Host "[1/5] Validating environment and dependencies for target '$Target'..."
Require-Command "java"
Require-Command "node"
Require-Command "npm"

if ($Target -eq "compose") {
    Require-Command "docker"
} else {
    Require-Command "kubectl"
}

Write-Host "[2/5] Running backend verification tests..."
Push-Location backend
try {
    .\mvnw.cmd test
    if ($LASTEXITCODE -ne 0) { throw "Backend tests failed. Deployment aborted." }
} finally {
    Pop-Location
}

Write-Host "[3/5] Building production frontend bundle..."
Push-Location frontend
try {
    npm ci
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed. Deployment aborted." }
} finally {
    Pop-Location
}

Write-Host "[4/5] Deploying to $Target..."
if ($Target -eq "compose") {
    docker compose -f infra/docker-compose.yml up -d --build
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose deployment failed." }
} else {
    kubectl apply -f infra/k8s/namespace.yaml
    kubectl apply -f infra/k8s/configmap.yaml
    kubectl apply -f infra/k8s/network-policy.yaml
    kubectl apply -f infra/k8s/backend-deployment.yaml
    kubectl apply -f infra/k8s/backend-hpa.yaml
    kubectl apply -f infra/k8s/backend-pdb.yaml
    kubectl apply -f infra/k8s/frontend-and-ingress.yaml

    kubectl rollout status deployment/loopiaz-backend -n $Namespace --timeout=300s
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Rollout failed! Triggering automatic rollback..."
        kubectl rollout undo deployment/loopiaz-backend -n $Namespace
        throw "Kubernetes rollout failed and was rolled back."
    }
}

Write-Host "[5/5] Running post-deploy smoke test against $HealthUrl..."
try {
    $resp = Invoke-WebRequest -Uri $HealthUrl -SkipCertificateCheck -TimeoutSec 10
    if ($resp.StatusCode -ne 200) { throw "Unexpected status code: $($resp.StatusCode)" }
    Write-Host "Deployment verified: $($resp.Content)"
} catch {
    if ($Target -ne "compose") {
        Write-Warning "Smoke check failed! Rolling back Kubernetes deployment..."
        kubectl rollout undo deployment/loopiaz-backend -n $Namespace
    }
    throw $_
}
