# 2. Firewall (WAF) & Network Protection Report

## 1. NGINX Layer-7 WAF Configuration
Implemented in [nginx.conf](file:///c:/Users/hp/Downloads/loopiaz/infra/nginx/nginx.conf) and [waf-rules.conf](file:///c:/Users/hp/Downloads/loopiaz/infra/nginx/waf-rules.conf):
- **HTTP Method Restrictions**: Allows only `GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS` (returns `405` otherwise); `/uploads/` restricted to `GET|HEAD`.
- **SQL Injection Filtering**: Blocks `UNION SELECT`, `SELECT ... FROM`, `INSERT INTO`, `DELETE FROM`, `DROP TABLE`, `information_schema`, `sleep(`, `benchmark(`, `waitfor delay`, and hex payloads in query strings (`403`).
- **XSS & Command Injection Filtering**: Blocks `<script`, `javascript:`, `onerror=`, `onload=`, `eval(`, `document.cookie`, and shell command chaining in query strings (`403`).
- **Path Traversal & Sensitive File Probing**: Blocks `..`, `%2e%2e`, null bytes, `.env`, `.git`, `.htaccess`, `wp-admin`, `phpmyadmin`, and `/actuator/env|heapdump` (`403`).
- **Bot / Scanner Protection**: Blocks known automated vulnerability scanners (`sqlmap`, `nikto`, `nessus`, `acunetix`, `nuclei`, `hydra`, `gobuster`, `dirbuster`, `masscan`, `zgrab`).
- **Rate Limiting & DDoS Controls**:
  - `auth_limit`: `5r/s` (`burst=10 nodelay`) and `client_max_body_size 1M` on `/api/auth/`.
  - `admin_limit`: `5r/s` (`burst=10 nodelay`) and `client_max_body_size 2M` on `/api/admin/`.
  - `payment_limit`: `5r/s` (`burst=15 nodelay`) and `client_max_body_size 1M` on `/api/payments/`.
  - `api_limit`: `20r/s` (`burst=40 nodelay`) on `/api/`.
  - `conn_limit`: `50` concurrent connections per IP (`429`), Slowloris timeouts (`client_body_timeout 20s`, `client_header_timeout 10s`).
- **Kubernetes Ingress WAF**: [frontend-and-ingress.yaml](file:///c:/Users/hp/Downloads/loopiaz/infra/k8s/frontend-and-ingress.yaml) enables ModSecurity and OWASP Core Rule Set (`enable-modsecurity: "true"`, `enable-owasp-core-rules: "true"`).

## 2. Application-Layer Firewall Filter
[SecurityAndRateLimitFilter.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/config/SecurityAndRateLimitFilter.java) enforces:
- Distributed Redis atomic Lua rate limiting per endpoint tier (`auth:`, `admin:`, `pay:`, `api:`) with trusted-proxy CIDR validation via [RequestIpResolver.java](file:///c:/Users/hp/Downloads/loopiaz/backend/src/main/java/com/loopiaz/config/RequestIpResolver.java).
- CSRF double-submit + `Origin` validation for cookie-authenticated mutating requests.
- Security response headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on sensitive paths).
- Centralized security logging to `SecurityMonitorService` on every WAF/CSRF/rate-limit block.
