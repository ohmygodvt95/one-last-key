#!/usr/bin/env bash
# Dumps both databases (vault + keycloak) to deploy/backups/, keeping KEEP_DAYS days.
# Usage: deploy/backup.sh   (run on the server, e.g. daily from cron)
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p backups
ts=$(date +%Y%m%d-%H%M%S)
out="backups/my-password-$ts.sql.gz"
docker compose -f compose.prod.yaml --env-file .env.prod exec -T mysql \
  sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --databases vault keycloak' \
  | gzip > "$out.tmp"
mv "$out.tmp" "$out"
find backups -name 'my-password-*.sql.gz' -mtime +"${KEEP_DAYS:-30}" -delete
echo "wrote $out"
