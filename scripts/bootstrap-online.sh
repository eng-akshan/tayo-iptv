#!/usr/bin/env bash
set -Eeuo pipefail

trap 'echo "Online installation failed at line $LINENO." >&2' ERR

REPOSITORY=""
REF="main"
ARCHIVE_URL=""
EXPECTED_SHA256=""
DOMAIN=""
ADMIN_EMAIL=""
MULTICAST="false"
INSTALL_ROOT="/opt/tayo"

usage() {
  cat <<'HELP'
Usage:
  bootstrap-online.sh --repo OWNER/REPO --domain iptv.example.com \
    --email admin@example.com [--ref main] [--multicast]

Or use any trusted HTTPS tar.gz archive:
  bootstrap-online.sh --archive-url https://example.com/tayo.tar.gz \
    --sha256 HEX --domain iptv.example.com --email admin@example.com
HELP
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo) REPOSITORY="${2:-}"; shift 2 ;;
    --ref) REF="${2:-}"; shift 2 ;;
    --archive-url) ARCHIVE_URL="${2:-}"; shift 2 ;;
    --sha256) EXPECTED_SHA256="${2:-}"; shift 2 ;;
    --domain) DOMAIN="${2:-}"; shift 2 ;;
    --email) ADMIN_EMAIL="${2:-}"; shift 2 ;;
    --multicast) MULTICAST="true"; shift ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage; exit 2 ;;
  esac
done

if [[ $EUID -ne 0 ]]; then
  echo "Run this bootstrapper with sudo." >&2
  exit 2
fi
if [[ ! "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ || "$DOMAIN" != *.* ]]; then
  echo "A valid --domain is required." >&2
  exit 2
fi
if [[ ! "$ADMIN_EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
  echo "A valid --email is required." >&2
  exit 2
fi
if [[ -n "$REPOSITORY" ]]; then
  if [[ ! "$REPOSITORY" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
    echo "--repo must use OWNER/REPO format." >&2
    exit 2
  fi
  if [[ ! "$REF" =~ ^[A-Za-z0-9._/-]+$ ]]; then
    echo "Invalid --ref." >&2
    exit 2
  fi
  ARCHIVE_URL="https://github.com/${REPOSITORY}/archive/${REF}.tar.gz"
fi
if [[ ! "$ARCHIVE_URL" =~ ^https:// ]]; then
  echo "Provide --repo or a trusted HTTPS --archive-url." >&2
  exit 2
fi
if [[ -n "$EXPECTED_SHA256" && ! "$EXPECTED_SHA256" =~ ^[A-Fa-f0-9]{64}$ ]]; then
  echo "--sha256 must be a 64-character SHA-256 digest." >&2
  exit 2
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl openssl tar

mkdir -p "$INSTALL_ROOT/releases" "$INSTALL_ROOT/shared"
TEMP_DIR="$(mktemp -d)"
RELEASE_DIR=""
cleanup() {
  local status=$?
  trap - EXIT
  if [[ $status -ne 0 && -n "$RELEASE_DIR" && -f "$RELEASE_DIR/.env" && ! -f "$INSTALL_ROOT/shared/.env" ]]; then
    cp "$RELEASE_DIR/.env" "$INSTALL_ROOT/shared/.env"
    chmod 600 "$INSTALL_ROOT/shared/.env"
    echo "Preserved failed-install configuration in $INSTALL_ROOT/shared/.env"
  fi
  rm -rf -- "$TEMP_DIR"
  exit "$status"
}
trap cleanup EXIT
ARCHIVE="$TEMP_DIR/tayo.tar.gz"

if [[ ! -f "$INSTALL_ROOT/shared/.env" ]]; then
  PRIOR_ENV="$(find "$INSTALL_ROOT/releases" -mindepth 2 -maxdepth 2 -type f -name .env -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -n1 | cut -d' ' -f2-)"
  if [[ -n "$PRIOR_ENV" && -f "$PRIOR_ENV" ]]; then
    cp "$PRIOR_ENV" "$INSTALL_ROOT/shared/.env"
    chmod 600 "$INSTALL_ROOT/shared/.env"
    echo "Recovered configuration from the previous incomplete release."
  fi
fi

echo "Downloading TAYO from $ARCHIVE_URL"
curl --fail --location --proto '=https' --tlsv1.2 \
  "$ARCHIVE_URL" --output "$ARCHIVE"

if [[ -n "$EXPECTED_SHA256" ]]; then
  printf '%s  %s\n' "$EXPECTED_SHA256" "$ARCHIVE" | sha256sum --check --status
fi

if tar -tzf "$ARCHIVE" | grep -Eq '(^/|(^|/)\.\.(/|$))'; then
  echo "Archive contains an unsafe path." >&2
  exit 1
fi

RELEASE_ID="$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 4)"
RELEASE_DIR="$INSTALL_ROOT/releases/$RELEASE_ID"
mkdir -p "$RELEASE_DIR"
tar -xzf "$ARCHIVE" --strip-components=1 -C "$RELEASE_DIR"

if [[ ! -f "$RELEASE_DIR/scripts/install-server.sh" ]]; then
  echo "Archive does not contain the TAYO installer." >&2
  exit 1
fi

if [[ -f "$INSTALL_ROOT/shared/.env" ]]; then
  ln -s "$INSTALL_ROOT/shared/.env" "$RELEASE_DIR/.env"
fi

chmod +x "$RELEASE_DIR/scripts/install-server.sh"
DOMAIN="$DOMAIN" ADMIN_EMAIL="$ADMIN_EMAIL" MULTICAST="$MULTICAST" \
  APP_DIR="$RELEASE_DIR" bash "$RELEASE_DIR/scripts/install-server.sh"

if [[ ! -f "$INSTALL_ROOT/shared/.env" ]]; then
  mv "$RELEASE_DIR/.env" "$INSTALL_ROOT/shared/.env"
  chmod 600 "$INSTALL_ROOT/shared/.env"
  ln -s "$INSTALL_ROOT/shared/.env" "$RELEASE_DIR/.env"
fi

ln -sfn "$RELEASE_DIR" "$INSTALL_ROOT/current"

echo "Online deployment release: $RELEASE_ID"
echo "Current release: $INSTALL_ROOT/current"
