# Installation and verification

For a complete production sequence including file upload, HTTPS, firewall, multicast selection, and go-live checks, see [DEPLOY_SERVER.md](DEPLOY_SERVER.md).

The recommended first installation is the Windows one-command deployer in that guide. Use the manual steps below for troubleshooting or customized infrastructure.

## Production host

Use Ubuntu 24.04, Docker Engine 27+ with Compose v2, at least 32 GB RAM for the target deployment, SSD storage, and a dedicated ingest interface. Clone into an isolated directory; this stack uses port 8080 by default and does not touch a WSXT installation.

```bash
cp .env.example .env
# edit all secrets and network policy values
docker compose build
docker compose up -d postgres redis
docker compose up migrate
docker compose run --rm seed
docker compose up -d
docker compose ps
```

For multicast plus RAM-backed HLS on Linux, use `docker compose -f docker-compose.yml -f deploy/docker-compose.multicast.yml -f deploy/docker-compose.ram-hls.yml up -d`. The multicast override publishes PostgreSQL and Redis on host loopback only for the worker.

After upgrading from Phase 1, the `migrate` service applies `20261207000200_phase2_operations`. Configure notification and backup variables in `.env`, rebuild the API and worker images, and confirm a worker heartbeat appears on the dashboard.

For Phase 3, set a new independent `PLAYBACK_TOKEN_SECRET`, then rebuild and run the `20261207000300_phase3_subscribers` migration. Do not reuse `JWT_ACCESS_SECRET` or publish device/customer authentication without HTTPS.

Phase 4 adds `vod_data`, `vod_import`, and `recording_data` volumes plus the `/player/` PWA. Configure media roots, retention, payment webhook secret, and only the sandbox payment endpoints currently being tested. Run migration `20261207000400_phase4_media_distribution` before starting the new worker image.

Phase 5 adds migration `20261207000500_phase5_production_hardening`. Set a unique 32+ character `MFA_ENCRYPTION_KEY`. For TSDuck analysis, set `TSDUCK_DEB_URL` to the official Debian package matching the worker image architecture and distribution, rebuild, and confirm `docker compose exec worker tsanalyze --version` succeeds.

Phase 6 adds migration `20261208000600_phase6_broadcast_completion` and the internal MediaMTX service. Keep MediaMTX ports private unless a separately authorized TLS proxy is deployed. Validate UDP multicast routing and SRT listener reachability from the worker namespace before enabling secondary outputs.

To run at boot, copy `deploy/systemd/tayo-iptv.service` to `/etc/systemd/system/`, update `WorkingDirectory`, then run `sudo systemctl daemon-reload && sudo systemctl enable --now tayo-iptv`.

## Authorized synthetic UDP test

From a machine/namespace that can reach the ingest interface:

```bash
ffmpeg -re -f lavfi -i testsrc2=size=1280x720:rate=25 -f lavfi -i sine=frequency=1000 \
  -c:v libx264 -preset veryfast -tune zerolatency -c:a aac -f mpegts \
  'udp://239.10.10.10:5000?pkt_size=1316&ttl=1'
```

Sign in, create a UDP source for that group, create a channel using the default Copy profile, and press Start. Verify:

```bash
curl -f http://localhost:8080/api/v1/health/ready
# HLS is protected; use the browser dashboard or include a valid Bearer access token.
curl -f -H "Authorization: Bearer <access-token>" http://localhost:8080/hls/<channel-id>/index.m3u8
docker compose logs --tail=100 worker
```

Stop the sender and confirm the channel changes to warning/offline after the configured stale window. Restart it and restart the channel. For reboot recovery, leave the desired state running, restart the worker container, and confirm reconciliation creates fresh segments.

Capacity claims require a representative load test. Record `docker stats`, interface throughput, HLS request rate, disk/RAM usage, and viewer concurrency while ramping traffic.
