# Loopiaz Performance Acceptance Criteria

| Metric | Target Objective | Automated Enforcement |
| :--- | :--- | :--- |
| **Concurrent Active Users** | 300,000 | Distributed 20-pod k6 `TestRun` ([k6-distributed-job.yaml](file:///d:/projects/loopiaz/infra/k8s/k6-distributed-job.yaml)) |
| **Availability** | 99.99% | Multi-AZ `topologySpreadConstraints` + `PodDisruptionBudget` (`minAvailable: 75%`) |
| **Cached API p95 Latency** | < 200 ms | k6 `abortOnFail: true` threshold on `cached_api_duration_ms` |
| **Normal API p95 Latency** | < 500 ms | k6 `abortOnFail: true` threshold on `normal_api_duration_ms` + Prometheus alert |
| **HTTP 5xx Error Rate** | < 0.1% | k6 `abortOnFail: true` threshold on `http_5xx_errors` + Prometheus alert |
| **No OOM / Memory Leaks** | 0 OOMKills | JVM `-XX:MaxRAMPercentage=75.0 -XX:+ExitOnOutOfMemoryError`, bounded L1 maps, 30m endurance test |
| **Zero-Downtime Rolling Deploy** | 0 dropped requests | `maxUnavailable: 0`, `preStop: sleep 5`, `server.shutdown=graceful` (30s drain) |
