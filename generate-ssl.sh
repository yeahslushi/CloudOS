#!/usr/bin/env bash
# generate-ssl.sh — generates a self-signed cert for local/dev use
set -e

DOMAIN="${1:-cloudos.local}"
OUT_DIR="./nginx/ssl"
mkdir -p "$OUT_DIR"

openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "$OUT_DIR/key.pem" \
  -out    "$OUT_DIR/cert.pem" \
  -subj   "/C=US/ST=Local/L=Local/O=CloudOS/CN=$DOMAIN" \
  -addext "subjectAltName=DNS:$DOMAIN,DNS:localhost,IP:127.0.0.1"

echo ""
echo "✓ Self-signed certificate generated for: $DOMAIN"
echo "  cert: $OUT_DIR/cert.pem"
echo "  key:  $OUT_DIR/key.pem"
echo ""
echo "Add to /etc/hosts:  127.0.0.1  $DOMAIN"
echo "Then start:         docker compose --profile production up -d"
