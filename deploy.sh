#!/usr/bin/env bash
# BotDeck Production Deploy Script (Contabo VPS)
# Usage:
#   ./deploy.sh                  # Pull & rebuild all BotDeck app services one-by-one (CPU-safe)
#   ./deploy.sh website          # Pull & rebuild only website
#   ./deploy.sh api website      # Pull & rebuild only api and website
set -euo pipefail

APP_DIR="/home/ubuntu/botdeck"
COMPOSE_CMD="docker compose -p botdeck -f docker-compose.production.yml --env-file .env.production"

cd "${APP_DIR}"

echo "==> [1/4] Pulling latest main from GitHub..."
git pull --ff-only origin main

if [ "$#" -gt 0 ]; then
  SERVICES=("$@")
else
  SERVICES=("api" "website" "dashboard" "admin" "broadcast-worker" "membership-worker")
fi

echo "==> [2/4] Rebuilding BotDeck services sequentially: ${SERVICES[*]}"
for svc in "${SERVICES[@]}"; do
  echo "    -> Building & restarting ${svc}..."
  ${COMPOSE_CMD} up -d --build --no-deps "${svc}"
done

echo "==> [3/4] Refreshing botdeck-nginx (picks up any nginx.conf inode updates)..."
${COMPOSE_CMD} up -d --force-recreate --no-deps nginx
docker exec botdeck-nginx sh -c "nginx -t && nginx -s reload"

echo "==> [4/4] BotDeck container status:"
${COMPOSE_CMD} ps
echo "Deploy completed cleanly!"
