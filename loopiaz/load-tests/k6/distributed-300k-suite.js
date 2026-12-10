import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'https://staging.loopiaz.com';
const MODE = __ENV.TEST_MODE || 'ramp_300k'; // baseline | ramp_300k | spike | stress_500k | endurance

const error5xxRate = new Rate('http_5xx_errors');
const cachedApiTrend = new Trend('cached_api_duration_ms');
const normalApiTrend = new Trend('normal_api_duration_ms');

const SCENARIOS = {
  baseline: {
    executor: 'constant-vus',
    vus: 1000,
    duration: '3m',
  },
  ramp_300k: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '2m', target: 1000 },
      { duration: '2m', target: 5000 },
      { duration: '2m', target: 10000 },
      { duration: '3m', target: 25000 },
      { duration: '3m', target: 50000 },
      { duration: '4m', target: 100000 },
      { duration: '5m', target: 200000 },
      { duration: '5m', target: 300000 },
      { duration: '3m', target: 0 },
    ],
  },
  spike: {
    executor: 'ramping-vus',
    startVUs: 10000,
    stages: [
      { duration: '1m', target: 10000 },
      { duration: '30s', target: 150000 },
      { duration: '3m', target: 150000 },
      { duration: '30s', target: 10000 },
      { duration: '2m', target: 0 },
    ],
  },
  stress_500k: {
    executor: 'ramping-vus',
    startVUs: 50000,
    stages: [
      { duration: '5m', target: 300000 },
      { duration: '5m', target: 500000 },
      { duration: '3m', target: 0 },
    ],
  },
  endurance: {
    executor: 'constant-vus',
    vus: 50000,
    duration: '30m',
  },
};

export const options = {
  scenarios: {
    active_load: SCENARIOS[MODE] || SCENARIOS.ramp_300k,
  },
  thresholds: {
    cached_api_duration_ms: [
      { threshold: 'p(95)<200', abortOnFail: true, delayAbortEval: '30s' },
    ],
    normal_api_duration_ms: [
      { threshold: 'p(95)<500', abortOnFail: true, delayAbortEval: '30s' },
    ],
    http_5xx_errors: [
      { threshold: 'rate<0.001', abortOnFail: true, delayAbortEval: '30s' },
    ],
  },
};

function recordResponse(res, trend) {
  trend.add(res.timings.duration);
  error5xxRate.add(res.status >= 500);
}

export default function () {
  const journey = Math.random();

  if (journey < 0.55) {
    // 55%: Anonymous catalog & cursor-paginated discovery
    group('browse_catalog_and_crew', () => {
      const rDept = http.get(`${BASE_URL}/api/departments`);
      recordResponse(rDept, cachedApiTrend);
      const rCrafts = http.get(`${BASE_URL}/api/crafts`);
      recordResponse(rCrafts, cachedApiTrend);
      const rStats = http.get(`${BASE_URL}/api/stats`);
      recordResponse(rStats, cachedApiTrend);
      const rCrew = http.get(`${BASE_URL}/api/crew?cursor=0&size=24`);
      recordResponse(rCrew, normalApiTrend);
      check(rCrew, { 'crew status 200': (r) => r.status === 200 });
    });
  } else if (journey < 0.80) {
    // 25%: Filtered crew search & casting calls
    group('filtered_search_and_casting', () => {
      const depts = ['Actor', 'Director', 'Cinematographer', 'Editor', 'Sound'];
      const dept = depts[Math.floor(Math.random() * depts.length)];
      const rSearch = http.get(`${BASE_URL}/api/crew?department=${dept}&cursor=0&size=24`);
      recordResponse(rSearch, normalApiTrend);
      const rCast = http.get(`${BASE_URL}/api/casting?department=${dept}&page=0&size=20`);
      recordResponse(rCast, normalApiTrend);
    });
  } else if (journey < 0.95) {
    // 15%: Authenticated user session (login + studio profile read)
    group('authenticated_creator_journey', () => {
      const loginRes = http.post(
        `${BASE_URL}/api/auth/login`,
        JSON.stringify({ email: 'lakshmanan@loopiaz.com', password: 'password123' }),
        { headers: { 'Content-Type': 'application/json' } }
      );
      recordResponse(loginRes, normalApiTrend);
      if (loginRes.status === 200) {
        const token = loginRes.json('token');
        if (token) {
          const profRes = http.get(`${BASE_URL}/api/studio/profile`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          recordResponse(profRes, normalApiTrend);
        }
      }
    });
  } else {
    // 5%: New user registration
    group('user_registration', () => {
      const uid = `${__VU}_${__ITER}_${Date.now()}`;
      const regRes = http.post(
        `${BASE_URL}/api/auth/register`,
        JSON.stringify({
          name: `Creator ${uid}`,
          email: `creator_${uid}@loopiaz-load.test`,
          password: 'TestPassword123!',
          department: 'Cinematography',
          location: 'Mumbai',
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
      recordResponse(regRes, normalApiTrend);
    });
  }

  // Realistic user think time (5s - 15s)
  sleep(Math.random() * 10 + 5);
}
