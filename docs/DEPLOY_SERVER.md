# Production server deployment

This runbook assumes Ubuntu 24.04 LTS, sudo access, a DNS name pointing to the server, and authorized stream sources. The reference deployment keeps the application on host loopback and terminates public HTTPS in host Nginx.

## One-command deployment from Windows

DNS must already point to the server, SSH key login must work, and the SSH user must have sudo access. From PowerShell in the project directory run:

```powershell
.\scripts\deploy-server.ps1 `
  -Server ubuntu@203.0.113.10 `
  -Domain iptv.example.com `
  -AdminEmail admin@example.com `
  -Multicast
```

Omit `-Multicast` for HTTP, unicast, or SRT-only input. Add `-SshPort 2222` when SSH uses a non-standard port. The command packages and uploads the project, installs required host packages, generates unique secrets, builds the stack, migrates and seeds PostgreSQL, configures Nginx and Let's Encrypt, enables UFW, checks readiness, and prints the temporary administrator password once.

## One-command online deployment

After the project has been pushed to a public GitHub repository, connect to the server and run:

```bash
curl -fsSL https://raw.githubusercontent.com/OWNER/REPO/main/scripts/bootstrap-online.sh | \
sudo bash -s -- \
  --repo OWNER/REPO \
  --domain iptv.example.com \
  --email admin@example.com \
  --multicast
```

Remove `--multicast` for unicast, HTTP, or SRT-only ingest. The bootstrapper downloads the repository over HTTPS, checks archive paths, installs into a versioned release directory, preserves `.env` secrets between upgrades, uses a stable Compose project name so PostgreSQL and media volumes remain attached, and then runs the complete server installer.

For a release archive hosted outside GitHub, replace `--repo` with `--archive-url` and provide `--sha256` so the downloaded archive is verified before extraction.

## 1. Record deployment inputs

- Server public IP and SSH user.
- Domain name, for example `iptv.example.com`.
- CPU architecture from `dpkg --print-architecture`.
- Ingest interface and source CIDRs.
- Whether UDP multicast must enter or leave the worker.
- Administrator email and a temporary unique password.
- SMTP/Telegram credentials when alerts are required.
- Provider sandbox credentials when payments are required.

## 2. Verify the host

```bash
lsb_release -ds
uname -m
free -h
df -h /
ip -br address
docker --version
docker compose version
sudo systemctl is-active docker
```

Use the official Docker Engine repository if Docker or the Compose plugin is missing. Do not install the legacy standalone `docker-compose` package.

## 3. Upload the application

Create an archive without local dependencies on the development machine and copy it to the server. Extract it into an isolated path such as `/opt/tayo/iptv-tayo`, owned by the deployment administrator. Do not copy `.env`, local database files, `node_modules`, or build output from another operating system.

## 4. Create production configuration

```bash
cd /opt/tayo/iptv-tayo
cp .env.example .env
openssl rand -hex 32
```

Generate a different random value for every password or signing key. At minimum replace:

- `POSTGRES_PASSWORD`
- `REDIS_PASSWORD` and the password inside `REDIS_URL`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `PLAYBACK_TOKEN_SECRET`
- `MFA_ENCRYPTION_KEY`
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`
- `GRAFANA_ADMIN_PASSWORD`
- `PUBLIC_BASE_URL=https://<domain>`
- `SOURCE_ALLOWED_CIDRS`

The installer automatically selects `WORKER_CPU_LIMIT` and `WORKER_MEMORY_LIMIT` below the detected VPS capacity. They can be tuned later in `/opt/tayo/shared/.env` after representative load testing.

For the first deployment, set `TSDUCK_ENABLED=false` unless `TSDUCK_DEB_URL` points to a package compatible with the worker's Debian base and CPU architecture. Enable it only after `tsanalyze --version` succeeds inside the worker.

Validate interpolation without printing the rendered configuration into shared logs:

```bash
docker compose config --quiet
```

## 5. Build, migrate, and seed

For unicast/HTTP/SRT input:

```bash
docker compose build --pull
docker compose up -d
docker compose run --rm seed
```

For UDP multicast input, use the Linux host-network override:

```bash
docker compose -f docker-compose.yml \
  -f deploy/docker-compose.multicast.yml \
  -f deploy/docker-compose.ram-hls.yml build --pull

docker compose -f docker-compose.yml \
  -f deploy/docker-compose.multicast.yml \
  -f deploy/docker-compose.ram-hls.yml up -d

docker compose -f docker-compose.yml \
  -f deploy/docker-compose.multicast.yml \
  -f deploy/docker-compose.ram-hls.yml run --rm seed
```

The one-shot `migrate` service applies all migrations before the API and worker start. The seed service safely upserts roles, the administrator, and the default copy profile.

## 6. Inspect startup

```bash
docker compose ps
docker compose logs --tail=200 migrate api worker web mediamtx
curl --fail http://127.0.0.1:8080/api/v1/health/live
curl --fail http://127.0.0.1:8080/api/v1/health/ready
```

When TSDuck is enabled:

```bash
docker compose exec worker tsanalyze --version
```

## 7. Add host HTTPS

Install Nginx and Certbot on the host. Create `/etc/nginx/sites-available/tayo`:

```nginx
server {
    listen 80;
    server_name iptv.example.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600;
    }
}
```

Replace the example domain, enable the site, test Nginx, then request the certificate:

```bash
sudo ln -s /etc/nginx/sites-available/tayo /etc/nginx/sites-enabled/tayo
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d iptv.example.com
sudo certbot renew --dry-run
```

## 8. Firewall

Allow SSH only from the administrator network when possible, plus public HTTP/HTTPS. Do not expose 8080, PostgreSQL, Redis, Grafana, MediaMTX, Prometheus, or worker ports.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from <admin-cidr> to any port 22 proto tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

## 9. First login and validation

1. Open `https://<domain>` and sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
2. Change the temporary password and enroll TOTP MFA.
3. Add an authorized input source and a test channel.
4. Verify start, HLS preview, stop, restart, signal loss, recovery, and backup-source failover.
5. If used, verify UDP/SRT output and internal MediaMTX RTSP publication.
6. Trigger a backup and run `scripts/restore-drill.sh` against it.
7. Run `scripts/load-hls.mjs` with an authorized playback URL and record resource use.

Do not enable real customers or production payment callbacks until HTTPS, backup restoration, failover, playback authorization, and representative load tests have passed.
