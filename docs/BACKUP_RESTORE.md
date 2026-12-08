# Backup and restore

Phase 2 automatically backs up PostgreSQL configuration/state into the `backup_data` volume, verifies each dump with `pg_restore --list`, stores its SHA-256 checksum, and applies `BACKUP_RETENTION_DAYS`. HLS segments are disposable and are never backed up.

Trigger a verified backup from the dashboard or `POST /api/v1/backups`, then inspect it with `GET /api/v1/backups`. To export a verified dump from Docker:

```bash
docker compose cp worker:/var/lib/tayo/backups/<verified-file>.dump ./backups/
```

```bash
mkdir -p backups
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > backups/tayo-$(date +%F-%H%M).dump
pg_restore --list backups/tayo-*.dump >/dev/null
```

Store `.env`, Compose overrides, TLS material, and Nginx changes in an encrypted configuration backup. Never commit secrets.

Restore into a stopped, isolated stack:

```bash
docker compose stop api worker
docker compose exec -T postgres dropdb -U "$POSTGRES_USER" --if-exists "$POSTGRES_DB"
docker compose exec -T postgres createdb -U "$POSTGRES_USER" "$POSTGRES_DB"
cat backups/tayo.dump | docker compose exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists
docker compose up -d api worker
```

Run `/health/ready`, sign in, inspect channel configuration, and perform a controlled start after every restore test.
