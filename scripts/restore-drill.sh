#!/usr/bin/env bash
set -euo pipefail

backup_file="${1:-}"
if [[ -z "$backup_file" || ! -f "$backup_file" ]]; then
  echo "Usage: bash scripts/restore-drill.sh /absolute/path/to/tayo.dump" >&2
  exit 2
fi
command -v docker >/dev/null || { echo "Docker is required" >&2; exit 2; }

container="tayo-restore-drill-${RANDOM}-$$"
cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker run -d --name "$container" \
  -e POSTGRES_PASSWORD=restore-drill-only \
  -e POSTGRES_DB=tayo_restore \
  postgres:16-alpine >/dev/null

for _ in $(seq 1 60); do
  if docker exec "$container" pg_isready -U postgres -d tayo_restore >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec "$container" pg_isready -U postgres -d tayo_restore >/dev/null
docker cp "$backup_file" "$container:/tmp/tayo.dump" >/dev/null
docker exec -e PGPASSWORD=restore-drill-only "$container" \
  pg_restore --exit-on-error --no-owner -U postgres -d tayo_restore /tmp/tayo.dump
table_count=$(docker exec -e PGPASSWORD=restore-drill-only "$container" \
  psql -At -U postgres -d tayo_restore -c \
  "select count(*) from information_schema.tables where table_schema='public';")
if [[ "$table_count" -lt 10 ]]; then
  echo "Restore failed validation: only $table_count public tables" >&2
  exit 1
fi
echo "Restore drill passed: $table_count public tables restored into an isolated temporary database."
