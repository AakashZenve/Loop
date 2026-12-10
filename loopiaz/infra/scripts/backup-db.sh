#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL backup script (AES-256 via GPG symmetric/recipient key)
BACKUP_DIR="${BACKUP_DIR:-/var/backups/loopiaz}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/loopiaz_${TIMESTAMP}.sql.gz.gpg"

if [[ -z "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]]; then
  echo "[backup] ERROR: BACKUP_ENCRYPTION_PASSPHRASE is required for encrypted backups." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[backup] Starting encrypted PostgreSQL backup to ${BACKUP_FILE}..."
docker exec loopiaz-postgres-primary pg_dump -U "${DB_USERNAME:-loopiaz}" -d loopiaz --no-owner --no-acl \
  | gzip -9 \
  | gpg --batch --yes --passphrase-fd 3 --symmetric --cipher-algo AES256 -o "${BACKUP_FILE}" \
    3<<<"${BACKUP_ENCRYPTION_PASSPHRASE}"

chmod 600 "${BACKUP_FILE}"

echo "[backup] Verifying encrypted backup decryption + gzip integrity..."
gpg --batch --yes --passphrase-fd 3 --decrypt "${BACKUP_FILE}" 3<<<"${BACKUP_ENCRYPTION_PASSPHRASE}" | gzip -t

echo "[backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -name "loopiaz_*.sql.gz.gpg" -type f -mtime +"${RETENTION_DAYS}" -delete
echo "[backup] Done: ${BACKUP_FILE}"
