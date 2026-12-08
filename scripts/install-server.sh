#!/usr/bin/env bash
set -Eeuo pipefail

trap 'echo "Installation failed at line $LINENO. Review the output above." >&2' ERR

DOMAIN="${DOMAIN:-}"
ADMIN_EMAIL="${ADMIN_EMAIL:-}"
MULTICAST="${MULTICAST:-false}"
APP_DIR="${APP_DIR:-/opt/tayo/iptv-tayo}"

if [[ $EUID -ne 0 ]]; then
  echo "Run this installer with sudo." >&2
  exit 2
fi
if [[ ! "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ || "$DOMAIN" != *.* ]]; then
  echo "DOMAIN must be a valid DNS name that already points to this server." >&2
  exit 2
fi
if [[ ! "$ADMIN_EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
  echo "ADMIN_EMAIL must be valid." >&2
  exit 2
fi
if [[ "$MULTICAST" != "true" && "$MULTICAST" != "false" ]]; then
  echo "MULTICAST must be true or false." >&2
  exit 2
fi
if [[ ! -f "$APP_DIR/docker-compose.yml" || ! -f "$APP_DIR/.env.example" ]]; then
  echo "TAYO source was not found in $APP_DIR." >&2
  exit 2
fi

. /etc/os-release
if [[ "${ID:-}" != "ubuntu" || "${VERSION_ID:-}" != "24.04" ]]; then
  echo "This installer requires Ubuntu 24.04 LTS; found ${PRETTY_NAME:-unknown}." >&2
  exit 2
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl nginx certbot python3-certbot-nginx ufw openssl

if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
    "$(dpkg --print-architecture)" "${UBUNTU_CODENAME:-$VERSION_CODENAME}" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
elif ! docker compose version >/dev/null 2>&1; then
  apt-get install -y docker-compose-plugin
fi
systemctl enable --now docker nginx

cd "$APP_DIR"

random_hex() { openssl rand -hex "${1:-32}"; }
replace_env() {
  local key="$1" value="$2"
  if grep -q "^${key}=" .env; then
    # Online releases link .env to /opt/tayo/shared/.env. Preserve that link
    # so operator changes remain effective across releases and retries.
    sed --follow-symlinks -i "s|^${key}=.*|${key}=${value}|" .env
  else
    printf '%s=%s\n' "$key" "$value" >> .env
  fi
}

if [[ ! -f .env ]]; then
  FRESH_INSTALL="true"
  cp .env.example .env
  DB_PASSWORD="$(random_hex 24)"
  REDIS_PASSWORD_VALUE="$(random_hex 24)"
  ADMIN_PASSWORD_VALUE="$(random_hex 12)"
  replace_env POSTGRES_PASSWORD "$DB_PASSWORD"
  replace_env REDIS_PASSWORD "$REDIS_PASSWORD_VALUE"
  replace_env DATABASE_URL "postgresql://tayo:${DB_PASSWORD}@postgres:5432/tayo?schema=public"
  replace_env REDIS_URL "redis://:${REDIS_PASSWORD_VALUE}@redis:6379"
  replace_env JWT_ACCESS_SECRET "$(random_hex 32)"
  replace_env JWT_REFRESH_SECRET "$(random_hex 32)"
  replace_env PLAYBACK_TOKEN_SECRET "$(random_hex 32)"
  replace_env MFA_ENCRYPTION_KEY "$(random_hex 32)"
  replace_env GRAFANA_ADMIN_PASSWORD "$(random_hex 16)"
  replace_env ADMIN_PASSWORD "$ADMIN_PASSWORD_VALUE"
  HOST_CPUS="$(nproc)"
  if (( HOST_CPUS >= 8 )); then
    replace_env WORKER_CPU_LIMIT "6.0"
  elif (( HOST_CPUS >= 4 )); then
    replace_env WORKER_CPU_LIMIT "3.0"
  elif (( HOST_CPUS >= 2 )); then
    replace_env WORKER_CPU_LIMIT "1.5"
  else
    replace_env WORKER_CPU_LIMIT "0.75"
  fi
  HOST_MEMORY_GB="$(( $(awk '/MemTotal/ {print $2}' /proc/meminfo) / 1024 / 1024 ))"
  if (( HOST_MEMORY_GB >= 32 )); then
    replace_env WORKER_MEMORY_LIMIT "16G"
  elif (( HOST_MEMORY_GB >= 16 )); then
    replace_env WORKER_MEMORY_LIMIT "8G"
  elif (( HOST_MEMORY_GB >= 8 )); then
    replace_env WORKER_MEMORY_LIMIT "4G"
  else
    replace_env WORKER_MEMORY_LIMIT "2G"
  fi
else
  FRESH_INSTALL="false"
  ADMIN_PASSWORD_VALUE="$(sed -n 's/^ADMIN_PASSWORD=//p' .env | head -n1)"
  if [[ -z "$ADMIN_PASSWORD_VALUE" || "$ADMIN_PASSWORD_VALUE" == change-me-* ]]; then
    ADMIN_PASSWORD_VALUE="$(random_hex 12)"
    replace_env ADMIN_PASSWORD "$ADMIN_PASSWORD_VALUE"
  fi
fi

replace_env ADMIN_EMAIL "$ADMIN_EMAIL"
replace_env PUBLIC_BASE_URL "https://${DOMAIN}"
replace_env COMPOSE_PROJECT_NAME "tayo-iptv"
replace_env TSDUCK_ENABLED "false"
replace_env TSDUCK_DEB_URL ""
chmod 600 .env

COMPOSE=(docker compose -f docker-compose.yml)
if [[ "$MULTICAST" == "true" ]]; then
  COMPOSE+=(
    -f deploy/docker-compose.multicast.yml
    -f deploy/docker-compose.ram-hls.yml
  )
fi

"${COMPOSE[@]}" config --quiet
"${COMPOSE[@]}" build --pull
# Recreate services so retries also migrate containers away from an obsolete
# Docker network. Named data volumes are retained by this operation.
"${COMPOSE[@]}" up -d --force-recreate
"${COMPOSE[@]}" run --rm seed
# A retry can replace the API while an existing Nginx container still caches
# the API's old Docker address. The web proxy is stateless, so recreate it once
# the stack has settled to refresh DNS and apply its host port binding.
"${COMPOSE[@]}" up -d --force-recreate --no-deps web

for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8080/api/v1/health/ready >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
if ! curl -fsS http://127.0.0.1:8080/api/v1/health/ready >/dev/null; then
  echo "TAYO did not become ready. Container status and diagnostic logs follow:" >&2
  "${COMPOSE[@]}" ps --all || true
  "${COMPOSE[@]}" logs --tail=150 api worker web || true
  exit 1
fi

cat > /etc/nginx/sites-available/tayo <<NGINX
server {
    listen 80;
    server_name ${DOMAIN};

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600;
    }
}
NGINX
ln -sfn /etc/nginx/sites-available/tayo /etc/nginx/sites-enabled/tayo
nginx -t
systemctl reload nginx

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

certbot --nginx --non-interactive --agree-tos --redirect \
  --email "$ADMIN_EMAIL" -d "$DOMAIN"
certbot renew --dry-run || echo "Warning: certificate renewal dry-run failed; inspect Certbot logs."

curl -fsS "https://${DOMAIN}/api/v1/health/ready" >/dev/null
"${COMPOSE[@]}" ps

cat <<RESULT

TAYO IPTV installation completed successfully.

URL: https://${DOMAIN}
Admin email: ${ADMIN_EMAIL}
Temporary admin password: $([[ "$FRESH_INSTALL" == "true" ]] && printf '%s' "$ADMIN_PASSWORD_VALUE" || printf '%s' 'unchanged; use the existing account password')
Multicast mode: ${MULTICAST}

Save the password now, sign in, change it immediately, and enable TOTP MFA.
TSDuck is intentionally disabled until a Debian-compatible package is pinned.
RESULT
