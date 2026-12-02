# Postgres 16 (same Alpine base as before, so existing data and collations stay valid) + pgvector for knowledge_db.
FROM postgres:16-alpine
ARG PGVECTOR_VERSION=v0.8.0
# OPTFLAGS="": no -march=native, so the image runs on any x86-64 CPU (local machine and Azure VM).
RUN apk add --no-cache --virtual .build-deps git build-base \
 && git clone --depth 1 --branch ${PGVECTOR_VERSION} https://github.com/pgvector/pgvector /tmp/pgvector \
 && cd /tmp/pgvector && make OPTFLAGS="" with_llvm=no && make with_llvm=no install \
 && cd / && rm -rf /tmp/pgvector && apk del .build-deps
