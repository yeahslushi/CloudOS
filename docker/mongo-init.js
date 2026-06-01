// docker/mongo-init.js
// Runs once on first Mongo startup (mount as /docker-entrypoint-initdb.d/)
db = db.getSiblingDB('cloudos');

db.createCollection('users');
db.createCollection('apps');

db.users.createIndex({ username: 1 }, { unique: true });
db.users.createIndex({ email: 1 }, { unique: true });
db.apps.createIndex({ appId: 1 }, { unique: true });

print('[mongo-init] CloudOS database initialized');
