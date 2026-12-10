# Loopiaz Load Test Results

## 1. Local Verified Benchmarks (Measured)

### 1.1 Backend Integration & Concurrent `MockMvc` Benchmark
- **Command**: `cd backend; .\mvnw.cmd test "-DargLine=-javaagent:..."`
- **Test Suite**: **9/9 Passed** (`ProductionReadinessTests`: 4/4, `StudioIntegrationTest`: 5/5, 0 failures, 0 errors).
- **16-Thread Concurrent Benchmark** (800 requests across `/api/departments`, `/api/crafts`, `/api/stats`, `/api/crew?page=0&size=24`):
  - **Total Requests**: 800
  - **Wall Time**: 424 ms
  - **Measured Throughput**: **1,886.8 req/s**
  - **Error Rate**: **0.00%** (0 failures)
  - **p50 Latency**: **5.38 ms**
  - **p95 Latency**: **19.98 ms** (Target: < 500 ms)
  - **p99 Latency**: **35.21 ms** (Target: < 1,000 ms)

### 1.2 Frontend Production Bundle Optimization (Measured)
- **Before**: Single monolithic `index-1Kqyv_FZ.js` = **446.93 kB** (`108.84 kB` gzip).
- **After (`npm run build`)**:
  - Initial entry `index-CpXp136_.js` = **74.45 kB** (`20.87 kB` gzip)
  - React vendor `vendor-react-D3F3s8fL.js` = **141.72 kB** (`45.48 kB` gzip)
  - Lazy-loaded chunks (`MyStudioPage`, `ProductionWorkspacePage`, `CastingPage`, `FilmsPage`, `PricingPage`, `FindCrewPage`, `SignInPage`, `DiscoverPage`, modals) loaded only on navigation.

## 2. Distributed Staging Load Test Plan (Not Yet Executed)
- **Script**: [distributed-300k-suite.js](file:///d:/projects/loopiaz/load-tests/k6/distributed-300k-suite.js)
- **Runner**: 20 parallel k6 pods via [k6-distributed-job.yaml](file:///d:/projects/loopiaz/infra/k8s/k6-distributed-job.yaml).
- **Stages**: `1k -> 5k -> 10k -> 25k -> 50k -> 100k -> 200k -> 300k` VUs + `spike` (150k) + `stress_500k` + `endurance` (50k VUs for 30m).
- **Status**: **Pending execution in staging environment** (`k6` and `kubectl` are not available on this local Windows workstation).
