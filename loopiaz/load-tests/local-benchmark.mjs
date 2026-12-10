import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JAR_PATH = path.resolve(__dirname, '../backend/target/loopiaz-backend-1.0.0.jar');

const BACKENDS = [
  { name: 'backend-1', port: 18081, healthy: false, activeConns: 0, proc: null },
  { name: 'backend-2', port: 18082, healthy: false, activeConns: 0, proc: null },
];
const LB_PORT = 18090;

function startBackend(node) {
  return new Promise((resolve, reject) => {
    const proc = spawn('java', [
      '-Xmx512m',
      '-jar', JAR_PATH,
      `--server.port=${node.port}`,
      `--spring.datasource.url=jdbc:h2:mem:loopiaz_${node.port};DB_CLOSE_DELAY=-1`,
      '--loopiaz.ratelimit.enabled=false',
      '--logging.level.root=WARN',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    node.proc = proc;
    let logs = '';
    proc.stdout.on('data', (d) => { logs += d.toString(); });
    proc.stderr.on('data', (d) => { logs += d.toString(); });
    const timeout = setTimeout(() => {
      console.error(`[${node.name} logs]:\n${logs.slice(-2000)}`);
      reject(new Error(`${node.name} startup timeout`));
    }, 60000);

    const poll = setInterval(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${node.port}/api/health/ready`);
        if (res.ok) {
          clearInterval(poll);
          clearTimeout(timeout);
          node.healthy = true;
          resolve();
        }
      } catch {
        // waiting for startup
      }
    }, 500);
  });
}

function pickLeastConn() {
  const healthy = BACKENDS.filter((b) => b.healthy);
  if (healthy.length === 0) return null;
  healthy.sort((a, b) => a.activeConns - b.activeConns);
  return healthy[0];
}

function startLoadBalancer() {
  const server = http.createServer((req, res) => {
    const target = pickLeastConn();
    if (!target) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'No healthy upstream backends' }));
      return;
    }

    target.activeConns++;
    const proxyReq = http.request({
      hostname: '127.0.0.1',
      port: target.port,
      path: req.url,
      method: req.method,
      headers: req.headers,
      timeout: 5000,
    }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, {
        ...proxyRes.headers,
        'X-LB-Upstream': target.name,
      });
      proxyRes.pipe(res);
      proxyRes.on('end', () => { target.activeConns--; });
    });

    proxyReq.on('error', () => {
      target.activeConns--;
      target.healthy = false;
      if (!res.headersSent) {
        res.writeHead(502);
        res.end('Bad Gateway');
      }
    });

    req.pipe(proxyReq);
  });

  // Active health checker every 1s
  const hcTimer = setInterval(async () => {
    for (const b of BACKENDS) {
      try {
        const r = await fetch(`http://127.0.0.1:${b.port}/api/health/ready`, { signal: AbortSignal.timeout(1000) });
        b.healthy = r.ok;
      } catch {
        b.healthy = false;
      }
    }
  }, 1000);

  return new Promise((resolve) => {
    server.listen(LB_PORT, '127.0.0.1', () => resolve({ server, hcTimer }));
  });
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function runLoadPhase(name, concurrency, durationMs) {
  const latencies = [];
  const upstreamHits = {};
  let total = 0;
  let errors = 0;
  const endAt = Date.now() + durationMs;

  const endpoints = [
    '/api/departments',
    '/api/crafts',
    '/api/stats',
    '/api/crew?page=0&size=24',
    '/api/casting',
    '/api/filmiaz',
  ];

  async function worker() {
    while (Date.now() < endAt) {
      const ep = endpoints[Math.floor(Math.random() * endpoints.length)];
      const t0 = performance.now();
      try {
        const res = await fetch(`http://127.0.0.1:${LB_PORT}${ep}`);
        await res.arrayBuffer();
        const dt = performance.now() - t0;
        total++;
        const up = res.headers.get('x-lb-upstream') || 'unknown';
        upstreamHits[up] = (upstreamHits[up] || 0) + 1;
        if (!res.ok) errors++;
        else latencies.push(dt);
      } catch {
        total++;
        errors++;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  latencies.sort((a, b) => a - b);
  const rps = (total / (durationMs / 1000)).toFixed(1);
  console.log(`\n=== ${name} (${concurrency} concurrent workers, ${durationMs / 1000}s) ===`);
  console.log(`Total Requests: ${total} | RPS: ${rps} | Errors: ${errors} (${((errors / Math.max(1, total)) * 100).toFixed(2)}%)`);
  console.log(`Latency (ms): p50=${percentile(latencies, 50).toFixed(2)} | p95=${percentile(latencies, 95).toFixed(2)} | p99=${percentile(latencies, 99).toFixed(2)}`);
  console.log(`Upstream Distribution: ${JSON.stringify(upstreamHits)}`);
}

async function main() {
  console.log('Starting 2 Spring Boot backend instances (18081, 18082)...');
  await Promise.all(BACKENDS.map(startBackend));
  console.log('Both backends READY.');

  const { server, hcTimer } = await startLoadBalancer();
  console.log(`Least-Connections Load Balancer listening on http://127.0.0.1:${LB_PORT}`);

  try {
    // Warmup
    await runLoadPhase('Warmup', 20, 3000);
    // Steady concurrent load
    await runLoadPhase('Concurrent Load (100 workers)', 100, 8000);

    // Failover test: kill backend-2 while load runs
    console.log('\n[Failover Test] Stopping backend-2 (port 18082)...');
    BACKENDS[1].proc.kill();
    await new Promise((r) => setTimeout(r, 1500));
    await runLoadPhase('Post-Failover Load (backend-1 only, 100 workers)', 100, 5000);
  } finally {
    clearInterval(hcTimer);
    server.close();
    for (const b of BACKENDS) {
      if (b.proc && !b.proc.killed) b.proc.kill();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
