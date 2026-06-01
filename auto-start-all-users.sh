#!/bin/bash
# Scan users folder and start containers automatically
for USER_ID in $(ls ./data/users); do
  ./user-container.sh $USER_ID
done

# Watch for new users automatically
inotifywait -m -e create --format "%f" ./data/users | while read NEW_USER; do
  ./user-container.sh $NEW_USER
done
