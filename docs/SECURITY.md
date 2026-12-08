# Security and HTTPS

The reference stack publishes only Nginx. PostgreSQL, Redis, Prometheus, Grafana, and the management API remain on an internal network. The multicast override binds PostgreSQL and Redis to loopback only so the host-network worker can reach them.

Terminate TLS at Nginx or a dedicated reverse proxy. Mount a full-chain certificate and key read-only, listen on 443 with TLS 1.2/1.3, redirect port 80, and set `PUBLIC_BASE_URL=https://headend.example.com`. Use an ACME client on the host; do not place certificate renewal credentials in the repository.

Recommended UFW baseline:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from <trusted-admin-cidr> to any port 22 proto tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Restrict ingest UDP/multicast with interface-specific host and upstream network rules. Never open 5432, 6379, 3000, worker management, Prometheus, or Grafana to the public internet.

MediaMTX remains on the private Compose network in the reference deployment. The multicast override binds RTSP to loopback only. Do not publish RTSP, HLS, WebRTC, RTMP, or SRT listener ports directly until the chosen read path has explicit authentication, TLS where supported, firewall policy, and subscriber authorization.

Use independent 32+ byte JWT secrets, a randomly generated database/Redis password, and a unique initial admin password. Rotate the seeded password immediately with `POST /api/v1/auth/change-password`. HLS requests are authorized through Nginx subrequests and require a valid access token on every playlist and segment request.

Use a separate random `MFA_ENCRYPTION_KEY` for AES-256-GCM protection of TOTP secrets. MFA enrollment requires the current password and a valid first code; enabling or disabling it revokes existing refresh tokens. Keep the key in the deployment secret manager and disaster-recovery secret inventory, never in database backups or source control.

Subscriber playback uses a separate `PLAYBACK_TOKEN_SECRET`. Playback credentials are stored only as SHA-256 hashes, device activation codes expire after 15 minutes, and subscription/channel authorization runs for every playlist and segment request. Nginx access logs deliberately omit query strings because subscriber players carry playback tokens in signed media URLs.

VOD imports are confined to `VOD_IMPORT_ROOT`; traversal paths and symlinks that escape that directory are rejected before FFmpeg runs. Mount import storage read-only wherever the operational workflow permits it. Recording and VOD output directories must not be exposed except through the Nginx authorization subrequest.

Payment callbacks require an HMAC-SHA256 signature using `PAYMENT_WEBHOOK_SECRET`. Use a long, random secret, rotate provider API keys outside the repository, restrict callback source networks where the provider publishes stable ranges, and reconcile successful payments against the provider dashboard. Edge caches must authorize every request before lookup and must never include playback credentials in access logs or cache metadata.
