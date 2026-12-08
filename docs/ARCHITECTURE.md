# Architecture and data flow

## Runtime components

```text
Browser -> Nginx :8080 -> React static UI
                     |-> /api and /socket.io -> NestJS API
Authorized UDP/RTP/HTTP source -> FFmpeg worker -> /dev/shm/tayo-hls/<channel> -> Nginx /hls
                                  |       |-> validated UDP/SRT secondary output
                                  |       |-> internal RTSP publish -> MediaMTX origin
                                  |       +-> FFprobe/TSDuck/content observations
                                  +-> Redis/BullMQ jobs and events
NestJS API -> PostgreSQL (configuration, users, metrics, events, audit)
NestJS API <-> Redis (jobs, transient state, pub/sub)
Prometheus <- API /metrics; Grafana <- Prometheus
```

The management API never constructs shell command strings. It validates DTOs and queues typed jobs. The worker loads trusted database records, builds an argument array, and uses `spawn()` with `shell: false`. FFmpeg runs in a separate, non-root container and writes only to the HLS volume.

## Channel lifecycle

1. An authenticated operator creates an input source, stream profile, and channel.
2. `POST /channels/:id/start` changes the desired state and submits an idempotent BullMQ job.
3. The worker validates the persisted source again, creates a channel-specific output directory, then starts FFmpeg in stream-copy mode by default.
4. Progress and stderr metadata update the stream session and emit WebSocket events.
5. The health loop checks process liveness, playlist freshness, segment creation, and last FFmpeg progress. A process alone is never sufficient for a healthy status.
6. Stop and restart jobs terminate gracefully, then force-kill after a bounded timeout.

## Trust boundaries

- Public: Nginx on HTTP/HTTPS only.
- Private Compose network: API, PostgreSQL, Redis, MediaMTX, Prometheus, Grafana.
- Host-network worker: required where multicast routing cannot reach a bridge. Its Redis/PostgreSQL credentials are server-only.
- The multicast override binds MediaMTX RTSP to host loopback only so the host-network worker can publish without exposing the gateway publicly.
- Media inputs: restricted by protocol allow-list and configurable CIDR policy. Credentials are not returned by list endpoints or logs.

## Availability model

Phase 1 stores desired state in PostgreSQL. On worker startup it reconciles channels whose desired state is `RUNNING`. BullMQ retries transient jobs with exponential backoff. One worker owns a channel through a Redis lock. Later phases extend the health state machine with confirmed backup-source failover and hysteresis.

## Data retention

High-volume `StreamMetric` rows should be partitioned by time in production and pruned by the included retention job. Events, alerts, and audit records have separate policies so operational history can outlive raw samples.
