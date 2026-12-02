#!/usr/bin/env bash
# Deploy the whole stack to an Ubuntu VM over SSH.
# Usage: scripts/deploy.sh azureuser@<public-ip> <path-to-private-key.pem>
set -euo pipefail
HOST=$1
KEY=$2
SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new $HOST"

echo "==> Installing Docker (if missing)"
$SSH 'command -v docker >/dev/null || curl -fsSL https://get.docker.com | sudo sh'

echo "==> Adding 2 GB swap (if missing) so image builds fit on small VMs"
$SSH 'swapon --show | grep -q . || (sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab)'

echo "==> Copying code"
tar czf - --exclude=node_modules --exclude=.next --exclude=__pycache__ \
  docker-compose.yml infra common services web | $SSH 'mkdir -p ~/app && tar xzf - -C ~/app'

echo "==> Copying secrets (.env, web on port 80)"
sed 's/^WEB_PORT=.*/WEB_PORT=80/' .env | $SSH 'umask 077 && cat > ~/app/.env'

echo "==> Building images one at a time (parallel builds next to the live stack can exhaust 4 GB RAM)"
$SSH 'cd ~/app && sudo COMPOSE_PARALLEL_LIMIT=1 docker compose build && sudo docker image prune -f >/dev/null'

echo "==> Starting"
$SSH 'cd ~/app && sudo docker compose up -d && sudo docker compose ps'

echo "==> Creating knowledge_db for RAG if missing (init scripts only run on an empty volume; idempotent)"
$SSH 'cd ~/app && sudo docker compose exec -T postgres sh /docker-entrypoint-initdb.d/knowledge.sh >/dev/null'

echo "==> Done: http://${HOST#*@}/"
