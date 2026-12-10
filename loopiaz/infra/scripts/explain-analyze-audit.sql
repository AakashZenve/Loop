-- Staging SQL Performance Audit Script (run with: psql -f explain-analyze-audit.sql)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, role, department, location
FROM crew_members
WHERE registered = true AND id > 0
ORDER BY id ASC
LIMIT 24;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, role, department, location
FROM crew_members
WHERE registered = true
  AND (LOWER(department) = LOWER('Director') OR LOWER(role) = LOWER('Director'))
  AND LOWER(location) LIKE LOWER('%Mumbai%')
ORDER BY id ASC
LIMIT 24;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, department, posted_at
FROM casting_calls
WHERE active = true
ORDER BY posted_at DESC
LIMIT 24;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, email, name
FROM users
WHERE token = 'lpz_auth_sample';
