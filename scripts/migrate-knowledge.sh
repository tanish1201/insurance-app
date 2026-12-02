#!/usr/bin/env bash
# Create knowledge_db on an existing Postgres volume (init scripts only run on an empty one). Safe to re-run.
# Usage (in the folder with docker-compose.yml): bash scripts/migrate-knowledge.sh [sudo]
set -euo pipefail
export MSYS_NO_PATHCONV=1   # stop Git Bash on Windows rewriting the container path
${1:-} docker compose exec -T postgres sh /docker-entrypoint-initdb.d/knowledge.sh
