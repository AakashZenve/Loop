# Loopiaz 300,000-User Capacity Planning & Cost Model

## 1. Realistic Traffic Model (300,000 Concurrent Active Users)
- **Think Time**: 10 seconds average (5–15s per action) -> **~30,000 avg RPS** / **~45,000 peak RPS**.
- **Traffic Mix**:
  - 55% Guest / Catalog Browsing (`/api/departments`, `/api/crafts`, `/api/stats`, `/api/crew?cursor=...`) — ~85% served by CDN/Redis cache.
  - 25% Filtered Search & Casting Calls — indexed PostgreSQL + PgBouncer (`transaction` pooling).
  - 15% Auth & Studio Reads — Redis O(1) session lookup (`loopiaz:session:*`).
  - 5% Registration & Profile Writes — PostgreSQL Primary writes.
- **Database QPS**: ~6,000–9,000 QPS (with Redis caching offloading ~75–85% of catalog/session reads).
- **Network Bandwidth**: ~1.5–3.5 Gbps (with Gzip/Brotli compression + compact prod JSON + CDN static offloading).

## 2. Progressive Scaling & Monthly INR Cost Estimates (ap-south-1)

| Tier (Concurrent Users) | App Pods (2 vCPU/2.5 GB) | PostgreSQL + Replicas | Redis HA | LB / CDN / Monitoring / Backups | Est. Monthly Cost (INR) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1,000 – 10,000** | 3–4 pods (auto-scaled) | 2 vCPU, 8 GB Multi-AZ | 2 GB (2 nodes) | 1x ALB + CloudFront + S3 backups | **₹22,000 – ₹32,000** |
| **50,000** | 8–10 pods | 4 vCPU, 16 GB + 1 Replica | 4 GB (2 nodes) | 1x ALB + WAF + CloudFront | **₹60,000 – ₹82,000** |
| **100,000** | 16–20 pods | 8 vCPU, 32 GB + 1 Replica | 8 GB (3 nodes) | Multi-AZ ALB + WAF + CloudFront | **₹1,20,000 – ₹1,58,000** |
| **300,000** | 36–60 pods (Karpenter Spot+OnDemand) | 16 vCPU, 64 GB + 2 Replicas | 16 GB Cluster | Multi-AZ LB + WAF + 3 TB CDN/S3 | **₹2,95,000 – ₹3,80,000** |
