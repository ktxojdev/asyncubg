#!/usr/bin/env bash
# First-boot script for a fresh Ubuntu 22.04 / 24.04 instance (AWS Lightsail or EC2).
#
# In Lightsail: Create instance -> Ubuntu 24.04 -> OS only -> (optional) Launch script:
#     #!/bin/bash
#     curl -fsSL https://raw.githubusercontent.com/ktxojdev/asyncubg/main/deploy/lightsail-boot.sh | sudo bash
# or just run the same line once over SSH. Safe to run again.
#
# It brings the machine to "Async backend deployed":
#   - Node.js 22 + the app in /opt/async (systemd service "async", port 3000, via deploy/install-server.sh)
#   - Caddy as the public HTTPS front door (port 80/443) for <ip-with-dashes>.sslip.io
#   - root and the default "ubuntu" user get the deploy key whose private half is the GitHub secret
#     BACKEND_SSH_KEY, so .github/workflows/deploy-s3.yml can pull, rebuild and restart the backend
#     on every push (Lightsail's default login user is "ubuntu", so CI runs `ssh ubuntu@HOST 'sudo bash -s'`).
#
# Safe to run again (for example after attaching a Lightsail static IP, to refresh the Caddy domain:
#     curl -fsSL https://raw.githubusercontent.com/ktxojdev/asyncubg/main/deploy/lightsail-boot.sh | sudo bash ).
set -euo pipefail
exec > >(tee -a /var/log/async-boot.log) 2>&1
export DEBIAN_FRONTEND=noninteractive

REPO="${ASYNC_REPO:-https://github.com/ktxojdev/asyncubg.git}"
SRC=/opt/async-src
DEPLOY_PUBKEY="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILBH03qub8ZBlT1bt4q1P1CNw5ypSU783JXlDfDNl3RP async-deploy"

echo "==> [async-boot] packages"
apt-get update -y
apt-get install -y git curl ca-certificates debian-keyring debian-archive-keyring apt-transport-https gnupg

echo "==> [async-boot] deploy key"
mkdir -p /root/.ssh && chmod 700 /root/.ssh
touch /root/.ssh/authorized_keys && chmod 600 /root/.ssh/authorized_keys
grep -qF "async-deploy" /root/.ssh/authorized_keys || echo "$DEPLOY_PUBKEY" >> /root/.ssh/authorized_keys
# Lightsail images log in as "ubuntu" (root SSH is often refused), so authorize the deploy key there too.
if id -u ubuntu >/dev/null 2>&1; then
  mkdir -p /home/ubuntu/.ssh && chmod 700 /home/ubuntu/.ssh
  touch /home/ubuntu/.ssh/authorized_keys && chmod 600 /home/ubuntu/.ssh/authorized_keys
  grep -qF "async-deploy" /home/ubuntu/.ssh/authorized_keys || echo "$DEPLOY_PUBKEY" >> /home/ubuntu/.ssh/authorized_keys
  chown -R ubuntu:ubuntu /home/ubuntu/.ssh
fi

echo "==> [async-boot] app source"
if [ -d "$SRC/.git" ]; then
  git -C "$SRC" fetch --depth 1 origin main && git -C "$SRC" reset --hard origin/main
else
  rm -rf "$SRC"
  git clone --depth 1 "$REPO" "$SRC"
fi
bash "$SRC/deploy/install-server.sh"

echo "==> [async-boot] Caddy (automatic HTTPS)"
if ! command -v caddy >/dev/null 2>&1; then
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

# The public hostname is derived from the machine's public IP: 1.2.3.4 -> 1-2-3-4.sslip.io
# (sslip.io is a public DNS service that answers with the IP in the name - no domain to buy).
PUB_IP="${ASYNC_PUBLIC_IP:-$(curl -fsS -m 10 https://api.ipify.org || true)}"
if [ -z "$PUB_IP" ]; then
  PUB_IP="$(hostname -I | awk '{print $1}')"
fi
DOMAIN="${ASYNC_BACKEND_DOMAIN:-$(echo "$PUB_IP" | tr '.' '-').sslip.io}"
echo "$DOMAIN" > /etc/async-backend-domain
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
	reverse_proxy 127.0.0.1:3000
}
CADDY
systemctl enable --now caddy
systemctl reload caddy || systemctl restart caddy

echo "==> [async-boot] done - backend URL: https://$DOMAIN"
