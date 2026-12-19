#!/usr/bin/env bash
# Host-level setup for the Async backend VM (Ubuntu). Safe to run again and again.
#
#   sudo bash deploy/provision-host.sh
#
# What it does:
#   - adds a 1 GB swap file (the $5 Lightsail plan has 512 MB RAM; Node + the VM engine
#     download need headroom, otherwise the kernel OOM-kills the server)
#   - installs Caddy as the public HTTPS front door on <public-ip-with-dashes>.sslip.io
#     (sslip.io is a free DNS service that answers with the IP in the name - no domain to buy)
#     and forwards 127.0.0.1:3000 (the Node server) to it
#
# Needs inbound TCP 80 and 443 open in the firewall (Lightsail: instance -> Networking ->
# IPv4 Firewall -> add HTTPS 443; port 80 is open by default).
#
# Called by .github/workflows/deploy-s3.yml (backend job) on every push, and by
# deploy/lightsail-boot.sh on first boot.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run with sudo:  sudo bash deploy/provision-host.sh" >&2
  exit 1
fi

# ---------- swap ----------
# This VM only has a few hundred MB of RAM, so give it a swap file that the kernel can page
# idle memory to. Without it the server was killed with "oom-kill" right after boot.
if ! swapon --show --noheadings 2>/dev/null | grep -q '/swapfile'; then
  echo "==> Adding 1 GB swap file"
  if [ ! -f /swapfile ]; then
    if ! fallocate -l 1G /swapfile 2>/dev/null; then
      dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
    fi
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
if [ -w /proc/sys/vm/swappiness ]; then
  sysctl -q -w vm.swappiness=30 || true
fi

# ---------- Caddy (automatic HTTPS) ----------
export DEBIAN_FRONTEND=noninteractive
if ! command -v caddy >/dev/null 2>&1; then
  echo "==> Installing Caddy"
  apt-get update -y
  apt-get install -y curl ca-certificates debian-keyring debian-archive-keyring apt-transport-https gnupg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

# The public hostname is derived from the machine's public IP: 1.2.3.4 -> 1-2-3-4.sslip.io
PUB_IP="${ASYNC_PUBLIC_IP:-$(curl -fsS -m 10 https://api.ipify.org || true)}"
if [ -z "$PUB_IP" ]; then
  PUB_IP="$(hostname -I | awk '{print $1}')"
fi
DOMAIN="${ASYNC_BACKEND_DOMAIN:-$(echo "$PUB_IP" | tr '.' '-').sslip.io}"
echo "$DOMAIN" > /etc/async-backend-domain

# Keep the process that is already running (async.service); Caddy only forwards to it.
# Caddy gets its TLS certificate over port 80 (ACME) and serves HTTPS on 443.
if [ "${ASYNC_CADDY_USE_PUBLIC_PORT:-1}" = "1" ]; then
  cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	reverse_proxy 127.0.0.1:3000
}
CADDY
  systemctl enable --now caddy
  systemctl reload caddy || systemctl restart caddy
else
  echo "==> Skipping Caddy config (ASYNC_CADDY_USE_PUBLIC_PORT=0)"
fi

echo "==> Host ready - backend URL: https://$DOMAIN"
