#!/bin/sh
# knowledge_db: ai-service's RAG index (pgvector). Runs after init.sh on a fresh volume, and again via
# scripts/migrate-knowledge.sh on existing volumes, so every statement is idempotent.
# The vector extension is not "trusted", so the superuser creates it here, not the service.
set -e
: "${KNOWLEDGE_DB_PASSWORD:?KNOWLEDGE_DB_PASSWORD is not set}"
psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" <<EOSQL
SELECT 'CREATE USER knowledge_user WITH PASSWORD ''${KNOWLEDGE_DB_PASSWORD}'''
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'knowledge_user')\gexec
SELECT 'CREATE DATABASE knowledge_db OWNER knowledge_user'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'knowledge_db')\gexec
REVOKE CONNECT ON DATABASE knowledge_db FROM PUBLIC;
\c knowledge_db
CREATE EXTENSION IF NOT EXISTS vector;
EOSQL
