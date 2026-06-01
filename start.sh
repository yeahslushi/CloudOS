#!/bin/bash

echo "🚀 Starting CloudOS..."

# Build workspace image if not built
docker compose --profile build build workspace-image

# Build frontend
docker run --rm -v $(pwd)/frontend:/app -w /app node:20-alpine sh -c "npm ci && npm run build"

# Start services
docker compose up -d

# Seed admin if not exists
docker compose exec cloudos node backend/scripts/seed.js || true

echo "✅ CloudOS running at http://localhost:3000"