# 8. Server & Infrastructure Security Report

## 1. Reverse Proxy, TLS & Container Hardening
- **TLS 1.2/1.3 Only**: [nginx.conf](file:///c:/Users/hp/Downloads/loopiaz/infra/nginx/nginx.conf) and [haproxy.cfg](file:///c:/Users/hp/Downloads/loopiaz/infra/haproxy/haproxy.cfg) enforce TLS 1.2+ with modern AEAD ciphers (`ECDHE-*-GCM-*` and `CHACHA20-POLY1305`), `ssl_session_tickets off`, HTTP-to-HTTPS 301 redirect, and HSTS (`max-age=31536000; includeSubDomains; preload`).
- **Actuator & Monitoring Protection**: `/actuator/` in NGINX is restricted to loopback and internal RFC1918 subnets; Prometheus (`9090`) and Grafana (`3001`) in `docker-compose.yml` bind to `127.0.0.1` only; HAProxy `:8404/stats` binds to `127.0.0.1` and requires HTTP Basic authentication (`HAPROXY_STATS_PASSWORD`).
- **Non-Root Containers & Kubernetes SecurityContext**:
  - [backend/Dockerfile](file:///c:/Users/hp/Downloads/loopiaz/backend/Dockerfile) runs as non-root user `loopiaz`.
  - [backend-deployment.yaml](file:///c:/Users/hp/Downloads/loopiaz/infra/k8s/backend-deployment.yaml) enforces `runAsNonRoot: true`, `runAsUser: 1000`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, and `seccompProfile: RuntimeDefault`.

## 2. Host Hardening & CI/CD Security Baseline
- **SSH & OS Firewall Recommendations (Production Host)**:
  - Disable SSH password authentication (`PasswordAuthentication no`, `PermitRootLogin no`) and restrict SSH (`22/tcp`) to bastion/admin VPN CIDRs via `ufw` / security groups.
  - Allow inbound `80/tcp` and `443/tcp,udp` only on edge load balancer/NGINX; keep `8080`, `5432`, `6379`, `9090`, `3001` closed externally.
  - Enable unattended OS security upgrades (`unattended-upgrades`).
- **CI/CD Security Gates**: [ci-cd-production.yml](file:///c:/Users/hp/Downloads/loopiaz/.github/workflows/ci-cd-production.yml) enforces Gitleaks secret scanning, `npm audit --audit-level=high`, Trivy `CRITICAL,HIGH` filesystem scanning, and full Maven test execution before deployment.
