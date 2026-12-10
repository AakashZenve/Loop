# Loopiaz Infrastructure Cost Estimate (INR / Month)

## 1. Workload Modeling Assumptions (Concurrent Users ≠ RPS)
With realistic user think time averaging **10 seconds** per page/action (5–15s think time) and ~60% of static/catalog traffic offloaded to CDN/Redis:
- **10,000 concurrent users** ≈ **1,000 RPS** (avg) / **2,000 RPS** (peak)
- **50,000 concurrent users** ≈ **5,000 RPS** (avg) / **8,500 RPS** (peak)
- **100,000 concurrent users** ≈ **10,000 RPS** (avg) / **16,000 RPS** (peak)
- **300,000 concurrent users** ≈ **30,000 RPS** (avg) / **45,000 RPS** (peak)

Assuming ~1,200–1,500 RPS sustained per 2 vCPU / 2.5 GB Spring Boot pod (with Redis L2 cache + PgBouncer):

## 2. Sizing & Monthly Cost Estimates (ap-south-1 Mumbai, INR)

| Component | 10,000 Concurrent | 50,000 Concurrent | 100,000 Concurrent | 300,000 Concurrent |
| :--- | :--- | :--- | :--- | :--- |
| **App Pods (2 vCPU, 2.5 GB)** | 3 pods (6 vCPU) | 8 pods (16 vCPU) | 15 pods (30 vCPU) | 36–40 pods (72–80 vCPU) |
| **HPA Scale-Out Threshold** | CPU 65% / 400 RPS/pod | CPU 65% / 400 RPS/pod | CPU 65% / 400 RPS/pod | CPU 65% / 400 RPS/pod |
| **PostgreSQL Primary + Replica** | 2 vCPU, 8 GB RAM (Multi-AZ) | 4 vCPU, 16 GB RAM + 1 Replica | 8 vCPU, 32 GB RAM + 1 Replica | 16 vCPU, 64 GB RAM + 2 Replicas |
| **Redis HA (Sentinel/Cluster)** | 2 GB (2 nodes) | 4 GB (2 nodes) | 8 GB (3 nodes) | 16 GB (3-shard Cluster) |
| **Load Balancer (NLB/ALB/Ingress)** | 1x Managed LB (200 Mbps) | 1x Managed LB (500 Mbps) | 2x Multi-AZ LB (1 Gbps) | Multi-AZ LB + CDN (3–5 Gbps) |
| **Storage (DB + EFS/S3 Media)** | 100 GB SSD + 100 GB S3 | 250 GB SSD + 500 GB S3 | 500 GB SSD + 1 TB S3 | 1 TB NVMe + 3 TB S3/CDN |
| **Est. Monthly Cost (INR)** | **₹22,000 – ₹30,000** | **₹58,000 – ₹78,000** | **₹1,15,000 – ₹1,50,000** | **₹2,85,000 – ₹3,65,000** |

> [!TIP]
> **Cost Optimization**: Using 1-year Compute Savings Plans / Spot nodes for stateless HPA burst pods (above the 4-pod baseline) and serving `/uploads/**` via S3 + CloudFront reduces 300k-user compute & egress costs by ~30–35%.
