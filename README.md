# TAYO IPTV HEADEND

Production-oriented, self-hosted IPTV headend and OTT management platform implementing Phases 1–6: headend operations, failover and monitoring, subscribers and protected playback, VOD/catch-up processing, installable subscriber player, multi-worker routing, edge templates, payment adapters, encrypted TOTP MFA, TSDuck metrics, restore/load tooling, MediaMTX origin publishing, real UDP/SRT outputs, content-quality analysis, and bulk controls.

> Only ingest and distribute content you are authorized to operate.

## Quick start (Ubuntu 24.04)

For a complete one-command upload and production installation from Windows PowerShell, use:

```powershell
.\scripts\deploy-server.ps1 -Server ubuntu@SERVER_IP -Domain iptv.example.com -AdminEmail admin@example.com -Multicast
```

See [docs/DEPLOY_SERVER.md](docs/DEPLOY_SERVER.md) for prerequisites and verification.

Once the repository is hosted on GitHub, the same guide provides a `curl | sudo bash` online installation command that downloads and installs TAYO directly on the server.

1. Install Docker Engine with the Compose plugin.
2. Copy `.env.example` to `.env` and replace every `change-me` value.
3. Run `docker compose up --build -d`.
4. Run `docker compose run --rm seed`.
5. Open `http://localhost:8080` and sign in with the seeded credentials from `.env`.

For multicast, production hardening, sample-stream verification, and recovery steps, see [docs/INSTALL.md](docs/INSTALL.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md).

## Local development

```bash
npm install
npm run prisma:generate
npm run dev
```

Local development still requires PostgreSQL, Redis, FFmpeg, and FFprobe. The Docker deployment is the reference environment.

## Commands

- `npm run build` — build shared code, API, worker, and web UI
- `npm test` — run unit tests
- `npm run prisma:migrate` — apply database migrations
- `npm run prisma:seed` — create the development administrator and sample profile

## Scope

Phases 1–4 are implemented. Production activation still requires authorized media, infrastructure-specific multicast/edge testing, provider sandbox certification, and representative load testing.
