# Phase 1 implementation plan

## Deliverables

1. Monorepo, shared contracts, lint/type/test configuration.
2. PostgreSQL schema and initial migration, Redis, authentication, refresh rotation, and RBAC.
3. CRUD for sources, profiles, categories, and channels with security validation.
4. BullMQ control plane and a dedicated FFmpeg process supervisor.
5. HLS output on RAM-backed storage, cleanup, reconciliation, and basic health checks.
6. Responsive React dashboard with channel controls, live HLS preview, and live updates.
7. Docker Compose, Nginx, Prometheus, Grafana, health checks, systemd unit, and operational docs.
8. Unit/integration checks and an authorized synthetic UDP-to-HLS acceptance procedure.

## Acceptance gate

The MVP passes when an authorized MPEG-TS UDP source can be saved, started, observed as healthy only after fresh HLS segments exist, played in the dashboard, stopped/restarted, and recovered after the worker restarts. Authentication must prevent an unauthenticated control operation.

## Deferred intentionally

Automated source failover, customer/subscriber workflows, device activation, EPG, VOD, payments, catch-up, and edge distribution belong to later phases and are not represented as functioning UI.
