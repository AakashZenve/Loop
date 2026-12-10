# Loopiaz Security Verification Report

## 1. Verified Controls
- **Password Hashing**: `BCryptPasswordEncoder(10)` in [AuthService.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/service/AuthService.java) with transparent legacy upgrade.
- **Endpoint Authorization**: Every mutating endpoint (`@PostMapping`, `@PutMapping`, `@DeleteMapping`) outside `/api/auth/{login,register,logout}` validates `Bearer` tokens via `authService.authenticate(authHeader)`.
- **CORS Enforcement**: `@CrossOrigin(origins = "*")` removed from all 14 controllers; [WebConfig.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/config/WebConfig.java) enforces `CORS_ALLOWED_ORIGINS`.
- **Atomic Distributed Rate Limiting & Proxy Trust**: [SecurityAndRateLimitFilter.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/config/SecurityAndRateLimitFilter.java) executes an atomic Redis Lua `INCR` + `EXPIRE` script and only trusts `X-Forwarded-For` / `X-Real-IP` when `request.getRemoteAddr()` matches `loopiaz.ratelimit.trusted-proxies`.
- **Kubernetes Isolation**: Non-root `SecurityContext` (`runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`) and [network-policy.yaml](file:///d:/projects/loopiaz/infra/k8s/network-policy.yaml) restricting ingress to `ingress-nginx` and `monitoring`.
- **Secrets Hygiene**: No hardcoded production credentials; secrets externalized via [secret.example.yaml](file:///d:/projects/loopiaz/infra/k8s/secret.example.yaml).
