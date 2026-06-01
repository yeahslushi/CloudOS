#!/usr/bin/env bash
# setup.sh — First-time local development setup
set -e

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

echo -e "${CYAN}"
echo "  ☁️  CloudOS — Local Dev Setup"
echo -e "${NC}"

# Check Node
if ! command -v node &>/dev/null; then
  echo -e "${RED}✗ Node.js not found. Install Node 20+: https://nodejs.org${NC}"
  exit 1
fi
NODE_VER=$(node -e "process.exit(parseInt(process.version.slice(1)) < 18 ? 1 : 0)" 2>/dev/null && echo "ok" || echo "old")
if [ "$NODE_VER" = "old" ]; then
  echo -e "${RED}✗ Node.js 18+ required (found $(node --version))${NC}"
  exit 1
fi
echo -e "${GREEN}✓ Node.js $(node --version)${NC}"

# Check MongoDB
if ! command -v mongod &>/dev/null && ! docker ps 2>/dev/null | grep -q mongo; then
  echo -e "${YELLOW}⚠  MongoDB not detected locally. Starting via Docker...${NC}"
  docker compose up mongo -d
  echo "  Waiting for MongoDB..."
  sleep 4
fi

# Copy .env
if [ ! -f .env ]; then
  cp .env.example .env
  echo -e "${GREEN}✓ Created .env from .env.example${NC}"
  echo -e "${YELLOW}  ⚠  Edit .env and set JWT_SECRET, SESSION_SECRET, ADMIN_PASSWORD${NC}"
fi

# Install backend deps
echo -e "\n${CYAN}Installing backend dependencies...${NC}"
npm install

# Install frontend deps
echo -e "\n${CYAN}Installing frontend dependencies...${NC}"
cd frontend && npm install && cd ..

# Build frontend
echo -e "\n${CYAN}Building frontend...${NC}"
cd frontend && npm run build && cd ..

# Seed database
echo -e "\n${CYAN}Seeding database...${NC}"
node backend/scripts/seed.js

echo -e "\n${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✓ Setup complete!${NC}"
echo -e ""
echo -e "  Start backend:   ${CYAN}npm start${NC}  (or ${CYAN}npm run dev${NC} for nodemon)"
echo -e "  Start frontend:  ${CYAN}cd frontend && npm run dev${NC}"
echo -e ""
echo -e "  App URL:         ${CYAN}http://localhost:3000${NC}"
echo -e "  Dev frontend:    ${CYAN}http://localhost:5173${NC}"
echo -e ""
echo -e "  Default login:   ${YELLOW}admin / admin123${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
