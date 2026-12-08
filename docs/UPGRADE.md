# Upgrade procedure

1. Read release notes and take a verified PostgreSQL/configuration backup.
2. Build images without stopping the active stack: `docker compose build`.
3. Inspect pending migrations in `prisma/migrations`.
4. In a maintenance window run `docker compose up -d migrate`, then `docker compose up -d`.
5. Verify `/api/v1/health/ready`, login, channel inventory, a controlled HLS start, and Prometheus scrape health.
6. Keep the previous image tags and database backup until operational verification finishes.

Schema migrations are forward operations. For a failed destructive migration, restore into an isolated database from the pre-upgrade dump instead of attempting ad-hoc SQL reversal.
