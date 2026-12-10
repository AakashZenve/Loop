# Loopiaz — Production-Grade Load Balancing & 300,000-User Scalability Report

## 1. Existing Architecture Audit Report

### 1.1 Current Stack Inventory
- **Frontend**: React 18.3.1, Vite 6.0.7, Tailwind CSS 3.4.17, Lucide Icons (`frontend/`).
- **Backend**: Java 21, Spring Boot 3.3.5, Spring Data JPA / Hibernate (`backend/`).
- **Database**: Embedded H2 file-based database (`jdbc:h2:file:./data/loopiazdb;DB_CLOSE_DELAY=-1;AUTO_SERVER=TRUE`) with H2 Web Console enabled (`/h2-console`).
- **Authentication**: Custom bearer token (`lpz_auth_<uuid>`) stored in a single `users.token` column.
- **File Storage**: Local filesystem (`./uploads/...`) via `FileStorageService`.

### 1.2 Identified Bottlenecks, SPOFs & Security Gaps (Pre-Optimization)
1. **Single-Node Database (SPOF)**: H2 file-based DB cannot support multi-instance horizontal scaling or 300,000 concurrent users' write locks.
2. **Missing Database Indexes**: `users.token`, `crew_members.department`, `crew_members.registered`, and `casting_calls.active` lacked secondary indexes, causing full-table scans on every authenticated request and catalog query.
3. **Unpaginated In-Memory Filtering**: `CrewController.getCrew()` called `crewMemberRepository.findAll()` and filtered `isRegistered()` in Java.
4. **Uncached Hot Endpoints**: `StatsController.getStats()` executed 6 separate `COUNT(*)` queries on every request; `DepartmentController`, `CraftController`, and `FilmiazController` hit the DB on every request.
5. **Plaintext Passwords & Single-Device Session Lockout**: `AuthController` compared raw plaintext passwords (`password.equals(user.getPassword())`), and `issueToken` overwrote a single `users.token` column.
6. **Frontend Monolithic Bundle & Polling**: Vite emitted a single `446.93 kB` (`108.84 kB` gzip) JS bundle, and `App.jsx` polled `/api/health` every 10 seconds per open browser tab.
7. **Missing Edge/LB & Observability**: No NGINX/HAProxy load balancer, no rate limiting, no security headers, and no Prometheus/Actuator metrics.

---

## 2. Proposed Scalable Architecture (300,000 Users)

```mermaid
flowchart LR
    Users["Users / Browsers (300k Registered)"] --> CDN["CDN / Edge WAF & DDoS"]
    CDN --> LB["NGINX / HAProxy Load Balancer (TLS 1.3, HTTP/2 & HTTP/3, Least Conn, Rate Limit)"]
    LB --> FE["Frontend Static Nginx / CDN Assets"]
    LB --> BE1["Spring Boot Instance 1 (:8080)"]
    LB --> BE2["Spring Boot Instance 2 (:8080)"]
    LB --> BE3["Spring Boot Instance N (:8080)"]
    BE1 & BE2 & BE3 --> Redis["Redis HA (Sessions + L2 Cache)"]
    BE1 & BE2 & BE3 --> PgBouncer["PgBouncer Connection Pool"]
    PgBouncer --> PGPrimary["PostgreSQL 16 Primary"]
    PGPrimary --> PGReplica["PostgreSQL Read Replica"]
    BE1 & BE2 & BE3 --> SharedFS["Shared Object Storage / NFS (/app/uploads)"]
    Prom["Prometheus"] --> BE1 & BE2 & BE3
    Grafana["Grafana Dashboards & Alerts"] --> Prom
```

---

## 3. Implemented Optimizations & Deliverables Index

| Deliverable | Implementation Artifact |
| :--- | :--- |
| **Load Balancer (NGINX & HAProxy)** | [infra/nginx/nginx.conf](file:///d:/projects/loopiaz/infra/nginx/nginx.conf), [infra/haproxy/haproxy.cfg](file:///d:/projects/loopiaz/infra/haproxy/haproxy.cfg) |
| **Horizontal Scaling & Containers** | [infra/docker-compose.yml](file:///d:/projects/loopiaz/infra/docker-compose.yml), [backend/Dockerfile](file:///d:/projects/loopiaz/backend/Dockerfile), [frontend/Dockerfile](file:///d:/projects/loopiaz/frontend/Dockerfile) |
| **Production Profile (PostgreSQL + Redis + HikariCP)** | [application-prod.properties](file:///d:/projects/loopiaz/backend/src/main/resources/application-prod.properties), [application-local.properties](file:///d:/projects/loopiaz/backend/src/main/resources/application-local.properties) |
| **Database Indexes & SQL Pagination** | [User.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/model/User.java), [CrewMember.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/model/CrewMember.java), [CastingCall.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/model/CastingCall.java), [CrewMemberRepository.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/repository/CrewMemberRepository.java) |
| **Redis Caching & Distributed Sessions** | [CacheConfig.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/config/CacheConfig.java), [CatalogCacheService.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/service/CatalogCacheService.java), [SessionTokenService.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/service/SessionTokenService.java) |
| **Security (BCrypt, Rate Limit, Headers, CORS)** | [AuthService.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/service/AuthService.java), [SecurityAndRateLimitFilter.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/config/SecurityAndRateLimitFilter.java), [WebConfig.java](file:///d:/projects/loopiaz/backend/src/main/java/com/loopiaz/config/WebConfig.java) |
| **Frontend Code Splitting & Lazy Loading** | [vite.config.js](file:///d:/projects/loopiaz/frontend/vite.config.js), [App.jsx](file:///d:/projects/loopiaz/frontend/src/App.jsx) |
| **Monitoring, Alerts & Backup Scripts** | [prometheus.yml](file:///d:/projects/loopiaz/infra/prometheus/prometheus.yml), [alerts.yml](file:///d:/projects/loopiaz/infra/prometheus/alerts.yml), [loopiaz-overview.json](file:///d:/projects/loopiaz/infra/grafana/dashboards/loopiaz-overview.json), [backup-db.sh](file:///d:/projects/loopiaz/infra/scripts/backup-db.sh) |
| **Load Testing (k6 300k + Local LB Benchmark)** | [loopiaz-load-test.js](file:///d:/projects/loopiaz/load-tests/k6/loopiaz-load-test.js), [local-benchmark.mjs](file:///d:/projects/loopiaz/load-tests/local-benchmark.mjs) |

---

## 4. 300,000-User Scalability & Production Readiness Assessment

- **Honest Verification Scope**:
  - **Verified locally on Windows**:
    - Backend compilation & executable JAR packaging (Java 21).
    - Full backend test suite: **9/9 tests passed** (`ProductionReadinessTests`: 4/4, `StudioIntegrationTest`: 5/5, 0 failures, 0 skipped).
    - 16-thread concurrent Spring Boot `MockMvc` benchmark (800 requests across `/api/departments`, `/api/crafts`, `/api/stats`, `/api/crew?page=0&size=24`): **1,886.8 req/s**, **0% errors**, **p50 = 5.38 ms**, **p95 = 19.98 ms**, **p99 = 35.21 ms**.
    - Frontend Vite production build: initial entry JS reduced from **446.93 kB** (`108.84 kB` gzip) to **74.45 kB** (`20.87 kB` gzip) + **141.72 kB** (`45.48 kB` gzip) React vendor chunk, with all secondary pages/modals code-split into lazy chunks.
  - **Requires staging/cloud environment for full execution**: Docker Compose stack (`docker`, `nginx`, `redis-server`, `psql`, and `k6` are not installed on this local Windows workstation; local multi-port socket binding was also constrained by the execution sandbox), TLS certificates, and the 7-stage distributed k6 load test up to 300,000 virtual users.
- **Capacity Guidance for 300,000 Registered Users**:
  - Assuming ~5–10% daily peak concurrency (~15,000–30,000 active sessions, ~2,000–5,000 req/s with CDN static offloading and Redis caching):
    - **App Tier**: 4–8 stateless Spring Boot instances (2 vCPU / 2–4 GB RAM each) with HPA / autoscaling on CPU > 70% or p95 latency > 350ms.
    - **Cache/Session Tier**: Redis Cluster / Sentinel (2+ GB RAM) serving `/api/departments`, `/api/crafts`, `/api/stats`, `/api/filmiaz`, and `loopiaz:session:*` tokens.
    - **Database Tier**: PostgreSQL 16 Primary (4–8 vCPU, 16 GB RAM, NVMe) + 1–2 Read Replicas behind PgBouncer (`transaction` pooling).
    - **Media Storage**: Migrate `/app/uploads` from shared NFS to S3/CloudFront CDN before exceeding 100k active creators.

## 5. Deployment & Rollback Procedure

1. **Pre-Deployment Backup**: Run `./infra/scripts/backup-db.sh` and verify gzip integrity.
2. **Staging Verification**: `docker compose -f infra/docker-compose.yml up -d --build` and run `k6 run -e TARGET_STAGE=smoke load-tests/k6/loopiaz-load-test.js`.
3. **Rolling Zero-Downtime Update**: Update one backend instance at a time (`docker compose up -d --no-deps backend-1`), waiting for `/api/health/ready` (`200 OK`) before proceeding to `backend-2` and `backend-3`. Graceful shutdown (`server.shutdown=graceful`) drains in-flight requests for up to 30s.
4. **Rollback**: Re-deploy the previous immutable container tag (`docker compose up -d --no-deps backend-1`) and restore the PostgreSQL dump if a schema migration occurred.
