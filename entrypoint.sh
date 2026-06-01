#!/bin/bash
# Automatically set container working directory to the user's home
if [ -z "$USER_ID" ]; then
  echo "USER_ID not set!"
  exit 1
fi

USER_HOME="/data/users/$USER_ID/home"
mkdir -p "$USER_HOME"
cd "$USER_HOME"

# Start the actual app (replace with your normal start command)
exec node /app/backend/server.js
