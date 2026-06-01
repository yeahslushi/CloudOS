#!/usr/bin/env bash
set -euo pipefail

cd /home/container 2>/dev/null || cd "$(dirname "$0")"

export PORT="${SERVER_PORT:-${PORT:-35509}}"
export NODE_ENV="${NODE_ENV:-production}"
export USER_DATA_DIR="${USER_DATA_DIR:-/home/container/data/users}"
export PUPPETEER_CACHE_DIR="${PUPPETEER_CACHE_DIR:-/home/container/.cache/puppeteer}"

log() { printf '[OxideOS] %s\n' "$*"; }
warn() { printf '[OxideOS warn] %s\n' "$*" >&2; }

mkdir -p "$USER_DATA_DIR" "$PUPPETEER_CACHE_DIR"

if [ ! -f package.json ]; then
  warn "package.json not found. Make sure the project files are uploaded to /home/container."
  exit 1
fi

if [ -z "${MONGODB_URI:-${MONGO_URI:-}}" ]; then
  warn "MONGODB_URI is not set. Use an external MongoDB URI in Pterodactyl variables."
  warn "Example: mongodb+srv://user:pass@cluster.mongodb.net/cloudos"
  exit 1
fi

if [ ! -d node_modules ]; then
  log "Installing backend dependencies"
  npm install --omit=dev
fi

if [ ! -d frontend/node_modules ]; then
  log "Installing frontend dependencies"
  (cd frontend && npm install)
fi

if [ ! -f frontend/dist/index.html ] || [ "${FORCE_BUILD:-0}" = "1" ]; then
  log "Building frontend"
  (cd frontend && npm run build)
fi

if [ "${PTERO_INSTALL_CHROME:-1}" = "1" ] && [ -z "${PUPPETEER_EXECUTABLE_PATH:-}" ]; then
  log "Checking Puppeteer Chrome install"
  npx puppeteer browsers install chrome || warn "Puppeteer Chrome install failed. Browser app may need a custom image with Chromium."
fi

if [ "${SEED_ON_START:-1}" = "1" ]; then
  log "Seeding database"
  node backend/scripts/seed.js || warn "Seed failed; continuing startup"
fi

log "Starting OxideOS on 0.0.0.0:${PORT}"
exec node backend/server.js
