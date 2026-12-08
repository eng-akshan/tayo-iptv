# Phase 5 production hardening and acceptance

The original roadmap ended at Phase 4. Phase 5 closes production-readiness gaps with verified MFA enrollment, MPEG-TS analysis, lifecycle retention, isolated restore drills, and repeatable HLS load measurements.

## TOTP MFA

Operator MFA uses standard 30-second, six-digit TOTP codes. Secrets are encrypted with AES-256-GCM using `MFA_ENCRYPTION_KEY`. Enrollment is staged: setup verifies the current password and stores a pending secret, while confirmation requires a valid authenticator code before MFA becomes active. Enabling or disabling MFA revokes all refresh tokens.

Setup flow, using an existing access token:

```bash
curl -sS -X POST https://headend.example.com/api/v1/auth/mfa/setup \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"your-current-password"}'

curl -sS -X POST https://headend.example.com/api/v1/auth/mfa/confirm \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

The setup response contains an `otpauthUri` and a manual base32 secret. Add either to an authenticator application. The login screen accepts the resulting code. Store `MFA_ENCRYPTION_KEY` in the deployment secret manager and back it up securely; losing it prevents validation of enrolled MFA secrets.

## TSDuck transport analysis

Every configured interval, the worker runs `tsanalyze --json --deterministic` against the newest MPEG-TS HLS segment. Continuity-counter errors and detected audio/video stream types are persisted in `StreamMetric`. A continuity count above `TSDUCK_MAX_CONTINUITY_ERRORS` changes channel health and enters the existing failover window.

Set `TSDUCK_DEB_URL` to an official package compatible with the worker's Debian base and architecture before building. If `tsanalyze` is unavailable, the worker logs one warning and continues using HLS freshness checks; it never pretends TSDuck analysis succeeded.

## Data retention

- `METRIC_RETENTION_DAYS` controls raw stream and server samples.
- `EVENT_RETENTION_DAYS` controls stream events and resolved or acknowledged alerts.
- `AUDIT_RETENTION_DAYS` controls audit logs.

Active unresolved alerts are never pruned by the retention run.

## Restore rehearsal

The drill creates an isolated temporary PostgreSQL container, restores a custom-format backup, validates the public tables, and always removes the temporary container. It never connects to production.

```bash
bash scripts/restore-drill.sh /var/lib/tayo/backups/tayo-example.dump
```

## HLS load measurement

```bash
HLS_LOAD_URL='https://headend.example.com/hls/CHANNEL/index.m3u8?token=TOKEN' \
HLS_LOAD_CONCURRENCY=100 HLS_LOAD_SECONDS=60 node scripts/load-hls.mjs
```

The report includes request rate, throughput, failures, and p50/p95/p99 latency. Run it with representative profiles while separately recording CPU, memory, disk, and interface throughput. Capacity is an observed deployment result, not a fixed promise.

## Acceptance checklist

1. Enroll MFA; verify password-only and invalid-code logins fail while a valid code succeeds.
2. Feed a controlled transport stream with continuity errors and confirm the metric, warning, notification, and failover threshold.
3. Confirm unresolved alerts survive retention while old resolved operational data is pruned.
4. Run the restore drill against the latest scheduled backup.
5. Ramp HLS load and record the first concurrency level that violates the operator's latency or error budget.
