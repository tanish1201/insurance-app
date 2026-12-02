#!/bin/sh
# Database-per-service: one database and one login per service.
# Each database refuses connections from every other service's user.
set -e
for svc in auth catalog order payment notification; do
  var=$(echo "${svc}_DB_PASSWORD" | tr 'a-z' 'A-Z')
  eval pw=\$$var
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<EOSQL
CREATE USER ${svc}_user WITH PASSWORD '${pw}';
CREATE DATABASE ${svc}_db OWNER ${svc}_user;
REVOKE CONNECT ON DATABASE ${svc}_db FROM PUBLIC;
EOSQL
done
