#!/usr/bin/env bash
set -Eeuo pipefail

COOKIE_FILE="${1:-}"
APP_DIR="${APP_DIR:-/opt/tayo/current}"

if [[ $EUID -ne 0 ]]; then
  echo "Run this helper with sudo or as root." >&2
  exit 2
fi
if [[ -z "$COOKIE_FILE" || ! -f "$COOKIE_FILE" ]]; then
  echo "Usage: $0 /path/to/youtube-cookies.txt" >&2
  exit 2
fi
if ! grep -qE '^# (Netscape HTTP Cookie File|HTTP Cookie File)' "$COOKIE_FILE"; then
  echo "The file is not a Netscape cookies.txt export." >&2
  exit 2
fi
if [[ ! -f "$APP_DIR/docker-compose.yml" || ! -e "$APP_DIR/.env" ]]; then
  echo "TAYO installation was not found in $APP_DIR." >&2
  exit 2
fi

ENV_FILE="$(readlink -f "$APP_DIR/.env")"
ENCODED="$(base64 -w 0 "$COOKIE_FILE")"
if grep -q '^YOUTUBE_COOKIES_BASE64=' "$ENV_FILE"; then
  sed -i "s|^YOUTUBE_COOKIES_BASE64=.*|YOUTUBE_COOKIES_BASE64=${ENCODED}|" "$ENV_FILE"
else
  printf '\nYOUTUBE_COOKIES_BASE64=%s\n' "$ENCODED" >> "$ENV_FILE"
fi
chmod 600 "$ENV_FILE"

cd "$APP_DIR"
docker compose -f docker-compose.yml up -d --force-recreate --no-deps worker
echo "YouTube cookies configured. Stop and start the affected channel from the panel."
echo "For security, remove the original cookies file after confirming playback."
