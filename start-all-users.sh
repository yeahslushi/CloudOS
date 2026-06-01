#!/bin/bash
# Automatically launch containers for all existing users
for USER_ID in $(ls ./data/users); do
  ./start-user-container.sh $USER_ID
done
