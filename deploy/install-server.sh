#!/usr/bin/env bash
# Install Async's Node server on a fresh Ubuntu 22.04 / 24.04 machine (EC2, Lightsail or any VM).
#
#   unzip async.zip -d async-app && cd async-app
#   sudo bash deploy/install-server.sh
#
# What it does:
#   - installs Node.js 22 if it is missing (or older than 20)
#   - copies the server files to /opt/async (no client/, no node_modules/)
#   - installs production dependencies with npm ci --omit=dev
#   - creates /opt/async/.env (from the ZIP's .env if present, else from deploy/.env.example)
#   - registers a systemd service "async" that listens on port 80 and restarts on failure
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run with sudo:  sudo bash deploy/install-server.sh" >&2
  exit 1
fi

SRC_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ ! -f "$SRC_ROOT/server.js" ]; then
  echo "server.js not found in $SRC_ROOT - run this script from inside the unpacked project folder." >&2
  exit 1
fi

APP_DIR=/opt/async
SERVICE_USER=async

# ---------- Node.js ----------
NEED_NODE=0
if ! command -v node >/dev/null 2>&1; then
  NEED_NODE=1
else
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "$NODE_MAJOR" -lt 20 ]; then NEED_NODE=1; fi
fi
if [ "$NEED_NODE" = "1" ]; then
  echo "==> Installing Node.js 22"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y curl ca-certificates gnupg
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "==> Node $(node --version), npm $(npm --version)"

# ---------- service user ----------
if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
fi

# ---------- copy app ----------
echo "==> Copying app to $APP_DIR"
systemctl stop async 2>/dev/null || true
mkdir -p "$APP_DIR"
for item in server.js package.json package-lock.json api lib routes scripts data mirrors public; do
  if [ -e "$SRC_ROOT/$item" ]; then
    rm -rf "${APP_DIR:?}/$item"
    cp -a "$SRC_ROOT/$item" "$APP_DIR/"
  fi
done
# Start the live site with a clean chat store and no dev uploads.
rm -rf "$APP_DIR/data/uploads" "$APP_DIR/uploads" "$APP_DIR/data/chat-local.json"

# ---------- environment file ----------
if [ -f "$SRC_ROOT/.env" ]; then
  cp "$SRC_ROOT/.env" "$APP_DIR/.env"
elif [ ! -f "$APP_DIR/.env" ]; then
  cp "$SRC_ROOT/deploy/.env.example" "$APP_DIR/.env"
fi
chmod 600 "$APP_DIR/.env"

# ---------- dependencies ----------
echo "==> Installing production dependencies"
(cd "$APP_DIR" && npm ci --omit=dev --no-audit --no-fund)

mkdir -p "$APP_DIR/data/uploads" "$APP_DIR/uploads"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"

# ---------- systemd service ----------
echo "==> Registering systemd service 'async'"
cat > /etc/systemd/system/async.service <<'UNIT'
[Unit]
Description=Async site (Node server)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=async
Group=async
WorkingDirectory=/opt/async
Environment=NODE_ENV=production
# 3000 = Caddy (HTTPS front door, deploy/lightsail-boot.sh) forwards to this port.
Environment=PORT=3000
EnvironmentFile=/opt/async/.env
# npm start runs the prestart hook (scripts/ensure-firefox-vm.mjs) which fetches the
# Firefox-in-WASM engine files into ~/.cache before the server comes up.
ExecStart=/usr/bin/npm start --silent
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable --now async
sleep 3
systemctl --no-pager --lines=8 status async || true

echo
echo "==> Async is installed."
echo "    Secret settings live in $APP_DIR/.env (edit with: sudo nano $APP_DIR/.env, then: sudo systemctl restart async)"
echo "    The server listens on 127.0.0.1:3000; Caddy (deploy/lightsail-boot.sh) publishes it on HTTPS."
echo "    Make sure your firewall / security group allows inbound TCP 80 and 443."
echo "    Check locally:  curl -s -o /dev/null -w '%{http_code}\\n' http://localhost:3000/app   (expect 200)"
