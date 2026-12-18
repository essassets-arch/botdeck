#!/usr/bin/env bash
# BotDeck Automated PostgreSQL Backup Script (Contabo VPS)
# Schedule daily via cron: 0 3 * * * /home/ubuntu/botdeck/scripts/backup-postgres.sh >> /var/log/botdeck-backup.log 2>&1
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/home/ubuntu/botdeck-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/botdeck-${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

echo "[$(date -u)] Starting BotDeck PostgreSQL backup -> ${OUT_FILE}"
docker exec botdeck-postgres pg_dump -U "${POSTGRES_USER:-botdeck}" "${POSTGRES_DB:-botdeck}" | gzip > "${OUT_FILE}"
chmod 600 "${OUT_FILE}"

# Optional off-server copy if RCLONE_REMOTE is configured (e.g., r2:botdeck-backups)
if [[ -n "${RCLONE_REMOTE:-}" ]]; then
  rclone copy "${OUT_FILE}" "${RCLONE_REMOTE}"
fi

# Prune local backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name "botdeck-*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
echo "[$(date -u)] Backup completed cleanly ($(du -h "${OUT_FILE}" | cut -f1))."
