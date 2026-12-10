import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'https://localhost';
const TARGET_STAGE = __ENV.TARGET_STAGE || 'all'; // 'smoke' | '100k' | 'all'

const errorRate = new Rate('loopiaz_errors');
const loginLatency = new Trend('loopiaz_login_ms');
const searchLatency = new Trend('loopiaz_crew_search_ms');

const STAGES_ALL = [
  { duration: '1m', target: 1000 },     // Stage 1: 1,000 VUs
  { duration: '2m', target: 5000 },     // Stage 2: 5,000 VUs
  { duration: '2m', target: 10000 },    // Stage 3: 10,000 VUs
  { duration: '3m', target: 25000 },    // Stage 4: 25,000 VUs
  { duration: '3m', target: 50000 },    // Stage 5: 50,000 VUs
  { duration: '5m', target: 100000 },   // Stage 6: 100,000 VUs
  { duration: '5m', target: 300000 },   // Stage 7: 300,000 VUs (distributed k6 cluster)
  { duration: '2m', target: 0 },
];

export const options = {
  stages: TARGET_STAGE === 'smoke'
    ? [{ duration: '30s', target: 100 }, { duration: '30s', target: 0 }]
    : STAGES_ALL,
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    http_req_failed: ['rate<0.01'],
    loopiaz_errors: ['rate<0.01'],
  },
  insecureSkipTLSVerify: true,
};

export default function () {
  const roll = Math.random();

  if (roll < 0.55) {
    // 55%: Public catalog & discovery browsing (cached + paginated)
    group('public_browse', () => {
      const r1 = http.get(`${BASE_URL}/api/departments`);
      const r2 = http.get(`${BASE_URL}/api/crafts`);
      const r3 = http.get(`${BASE_URL}/api/stats`);
      const t0 = Date.now();
      const r4 = http.get(`${BASE_URL}/api/crew?page=0&size=24`);
      searchLatency.add(Date.now() - t0);

      const ok = check(r1, { 'depts 200': (r) => r.status === 200 })
        && check(r2, { 'crafts 200': (r) => r.status === 200 })
        && check(r3, { 'stats 200': (r) => r.status === 200 })
        && check(r4, { 'crew 200': (r) => r.status === 200 });
      errorRate.add(!ok);
    });
  } else if (roll < 0.80) {
    // 25%: Filtered crew search & casting calls
    group('search_and_casting', () => {
      const depts = ['Actor', 'Director', 'Cinematographer', 'Editor', 'Sound'];
      const dept = depts[Math.floor(Math.random() * depts.length)];
      const r1 = http.get(`${BASE_URL}/api/crew?department=${dept}&page=0&size=24`);
      const r2 = http.get(`${BASE_URL}/api/casting?department=${dept}`);
      const ok = check(r1, { 'filtered crew 200': (r) => r.status === 200 })
        && check(r2, { 'casting 200': (r) => r.status === 200 });
      errorRate.add(!ok);
    });
  } else if (roll < 0.95) {
    // 15%: Concurrent user login
    group('auth_login', () => {
      const t0 = Date.now();
      const res = http.post(
        `${BASE_URL}/api/auth/login`,
        JSON.stringify({ email: 'lakshmanan@loopiaz.com', password: 'password123' }),
        { headers: { 'Content-Type': 'application/json' } }
      );
      loginLatency.add(Date.now() - t0);
      const ok = check(res, { 'login 200 or 429': (r) => r.status === 200 || r.status === 429 });
      errorRate.add(!ok);
    });
  } else {
    // 5%: New user registration
    group('auth_register', () => {
      const id = `${__VU}_${__ITER}_${Date.now()}`;
      const res = http.post(
        `${BASE_URL}/api/auth/register`,
        JSON.stringify({
          name: `Load User ${id}`,
          email: `load_${id}@loopiaz-test.com`,
          password: 'TestPassword123!',
          department: 'Cinematography',
          location: 'Mumbai',
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
      const ok = check(res, { 'register 201 or 429': (r) => r.status === 201 || r.status === 429 });
      errorRate.add(!ok);
    });
  }

  sleep(Math.random() * 2 + 0.5);
}
