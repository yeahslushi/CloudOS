#!/bin/bash
# Launch a user container
# Usage: ./start-user-container.sh <USER_ID>

USER_ID=$1
if [ -z "$USER_ID" ]; then
  echo "Error: Please provide a USER_ID"
  exit 1
fi

USER_DIR="./data/users/$USER_ID"
mkdir -p "$USER_DIR/home"

# If container already exists, skip
if docker ps -a --format '{{.Names}}' | grep -q "^cloudos-$USER_ID$"; then
  echo "Container for $USER_ID already exists, starting it..."
  docker start cloudos-$USER_ID
  exit 0
fi

docker run -d \
  --name cloudos-$USER_ID \
  --restart unless-stopped \
  -v "$USER_DIR":/data/users/$USER_ID \
  -v ./frontend/dist:/app/frontend/dist:ro \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -e NODE_ENV=production \
  -e PORT=35509 \
  -e MONGODB_URI=mongodb://mongo:27017/cloudos \
  -e JWT_SECRET=please_change_this_jwt_secret_in_production \
  -e SESSION_SECRET=please_change_this_session_secret \
  -e USER_DATA_DIR=/data/users \
  -e START_DIR=/data/users/$USER_ID/home \
  -e CONTAINER_IMAGE=cloudos-user:latest \
  -e CONTAINER_RAM=2g \
  -e CONTAINER_CPUS=1.5 \
  -e VNC_BASE_PORT=6900 \
  -e HOST_ADDR=localhost \
  --network version5_cloudos_net \
  version5-cloudos
