#!/usr/bin/env bash
# Codespaces / dev container: build and start the whole stack with demo data, then print the logins.
set -euo pipefail
cd "$(dirname "$0")/.."
# In Codespaces the site is served over https on a forwarded domain; cookies must be Secure and the origin must match.
if [ -n "${CODESPACE_NAME:-}" ]; then
  export APP_URL="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  export COOKIE_SECURE=true
fi
docker compose up -d --build
echo "Waiting for the app to become healthy…"
for i in $(seq 1 60); do
  if curl -fsS http://localhost:3000/api/ready >/dev/null 2>&1; then break; fi
  sleep 3
done
bash scripts/demo-credentials.sh
