# Phase 2 operations

Phase 2 adds confirmed automatic recovery, multi-source failover, real-time resource telemetry, deduplicated Telegram/email alerts, and verified PostgreSQL backups.

## Failover state machine

Each channel's sources are ordered by `ChannelSource.priority`; priority `0` is primary. A stale or missing HLS output starts the failure-confirmation timer. After `failoverAfterSec`, and only when `failoverCooldownSec` has elapsed, the worker probes backups in priority order with FFprobe and switches to the first healthy input.

The event history distinguishes `UPSTREAM_SIGNAL_FAILURE` from `LOCAL_ENGINE_FAILURE`. Local FFmpeg crashes use exponential process recovery and do not incorrectly blame the upstream source. Cooldown prevents rapid source flapping. When `autoReturnPrimary` is enabled, the primary must pass repeated probes for `primaryRecoverySec` before traffic returns.

## Notifications

Set `TELEGRAM_ENABLED=true`, `TELEGRAM_BOT_TOKEN`, and `TELEGRAM_CHAT_ID` for Telegram. For email set `EMAIL_ENABLED=true`, the SMTP variables, and `ALERT_EMAIL_TO`. Secrets belong only in `.env` or an external secret manager.

Alerts are persisted, deduplicated while active, cooled down in Redis, and followed by recovery messages. Covered events include signal loss/recovery, process failure, failover, server disconnect/recovery, high CPU/RAM, low storage, and backup failure/success.

## Resource monitoring

Every worker registers a heartbeat and samples CPU, RAM, free HLS storage, RX/TX throughput, and assigned channel count. The management API marks stale workers offline independently, which lets it alert even when the worker process itself has died. Raw samples are stored in `ServerMetric` and exposed to Prometheus and the dashboard.

## Backups

The worker creates PostgreSQL custom-format dumps, verifies each dump with `pg_restore --list`, calculates SHA-256, records the result, and prunes files older than `BACKUP_RETENTION_DAYS`. `BACKUP_CRON` uses a five-field cron pattern. Manual backups are available to admins through `POST /api/v1/backups` and the dashboard.

Restore testing remains a deliberate administrator action; see [BACKUP_RESTORE.md](BACKUP_RESTORE.md).

## Phase 2 acceptance test

1. Configure one primary and one authorized backup source for a channel.
2. Start the channel and confirm fresh HLS plus an `ONLINE` state.
3. Stop the primary source. Confirm a warning first, then a recorded failover only after the configured confirmation window.
4. Confirm the active input changes, HLS resumes, and one deduplicated notification arrives.
5. Restore the primary and, if enabled, confirm return only after the stable recovery window.
6. Stop the worker and confirm the API watchdog creates a server-disconnected alert.
7. Trigger a backup, verify status `VERIFIED`, and perform an isolated restore test.
