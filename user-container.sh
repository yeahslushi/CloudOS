#!/bin/bash
# Automatically create/start a container for a user
# Usage: ./user-container.sh <USER_ID>

USER_ID=$1
if [ -z "$USER_ID" ]; then
  echo "Error: Provide USER_ID"
  exit 1
fi

USER_DIR="./data/users/$USER_ID"
mkdir -p "$USER_DIR/home"

# Start container if not exists
if ! docker ps -a --format '{{.Names}}' | grep -q "^cloudos-$USER_ID$"; then
  docker run -d \
    --name cloudos-$USER_ID \
    --restart unless-stopped \
    -v "$USER_DIR":/data/users/$USER_ID \
    -v ./frontend/dist:/app/frontend/dist:ro \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -e NODE_ENV=production \
    -e MONGODB_URI=mongodb://mongo:27017/cloudos \
    -e JWT_SECRET=please_change_this_jwt_secret_in_production \
    -e SESSION_SECRET=please_change_this_session_secret \
    -e USER_ID=$USER_ID \
    --network version5_cloudos_net \
    version5-cloudos
else
  echo "Container for $USER_ID exists, starting it..."
  docker start cloudos-$USER_ID
fi
