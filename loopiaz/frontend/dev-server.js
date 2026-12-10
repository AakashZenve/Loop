import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname);
const PUBLIC_DIR = path.resolve(__dirname, 'public');

const PORT = 3000;
const SPRING_BOOT_HOST = 'localhost';
const SPRING_BOOT_PORT = 8080;

const ALLOWED_ORIGINS = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jsx': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function isContainedPath(baseDir, targetPath) {
  const rel = path.relative(baseDir, targetPath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, X-CSRF-TOKEN, Idempotency-Key');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Proxy /api/* and /uploads/* to Spring Boot
  if (req.url.startsWith('/api') || req.url.startsWith('/uploads')) {
    const proxyReq = http.request(
      {
        host: SPRING_BOOT_HOST,
        port: SPRING_BOOT_PORT,
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', () => {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Backend server unavailable' }));
    });

    req.pipe(proxyReq);
    return;
  }

  let rawPath = '/';
  try {
    rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (rawPath.includes('\0') || rawPath.includes('..')) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let safePath = rawPath === '/' || rawPath === '/index.html' ? '/standalone.html' : rawPath;
  const relPath = safePath.replace(/^\/+/, '');
  let candidate = path.resolve(ROOT_DIR, relPath);
  if (!isContainedPath(ROOT_DIR, candidate)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    const publicCandidate = path.resolve(PUBLIC_DIR, relPath);
    if (isContainedPath(PUBLIC_DIR, publicCandidate) && fs.existsSync(publicCandidate) && fs.statSync(publicCandidate).isFile()) {
      candidate = publicCandidate;
    } else {
      candidate = path.resolve(ROOT_DIR, 'standalone.html');
    }
  }

  const ext = path.extname(candidate).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(candidate, (readErr, content) => {
    if (readErr) {
      res.writeHead(500);
      res.end('500 Server Error');
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Loopiaz Dev Server listening on http://127.0.0.1:${PORT} -> backend :${SPRING_BOOT_PORT}`);
});
