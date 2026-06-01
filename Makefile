.PHONY: help build dev up down logs seed shell clean

help:
	@echo "CloudOS — Available commands:"
	@echo ""
	@echo "  make build     Build frontend assets"
	@echo "  make dev       Start backend in dev mode (nodemon)"
	@echo "  make up        Start full Docker stack"
	@echo "  make down      Stop Docker stack"
	@echo "  make logs      Tail logs from all services"
	@echo "  make seed      Seed database with defaults"
	@echo "  make shell     Open shell in cloudos container"
	@echo "  make clean     Remove containers, volumes, and built files"
	@echo ""

build:
	docker run --rm -v $(PWD)/frontend:/app -w /app node:20-alpine sh -c "npm ci && npm run build"

dev:
	npm run dev

up:
	docker compose up -d
	@echo ""
	@echo "✓ CloudOS is starting up..."
	@echo "  App:    http://localhost:3000"
	@echo "  Mongo:  mongodb://localhost:27017/cloudos"
	@echo ""

down:
	docker compose down

logs:
	docker compose logs -f

seed:
	docker compose exec cloudos node backend/scripts/seed.js

shell:
	docker compose exec cloudos /bin/bash

clean:
	docker compose down -v --remove-orphans
	rm -rf frontend/dist
	@echo "Cleaned up containers, volumes, and build artifacts."
