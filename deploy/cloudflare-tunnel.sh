#!/usr/bin/env bash
# Public HTTPS for the backend WITHOUT opening port 443: a Cloudflare "quick tunnel".
#
#   sudo bash deploy/cloudflare-tunnel.sh
#
# Why: the Lightsail firewall only lets 22 and 80 in until HTTPS/443 is added by hand (console or
# Lightsail API - the S3 IAM user cannot change it). cloudflared dials OUT to Cloudflare's edge and
# publishes https://<random>.trycloudflare.com -> http://127.0.0.1:3000, so no inbound port is
# needed. No Cloudflare account is required for a quick tunnel.
#
# Output: prints the current public URL (https://<host>.trycloudflare.com) on the last line.
# The GitHub workflow writes that URL into the S3 app-config.js (apiBase). Quick-tunnel hostnames
# change whenever cloudflared restarts, so .github/workflows/sync-tunnel.yml re-reads it on a
# schedule and updates app-config.js when it changed.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run with sudo:  sudo bash deploy/cloudflare-tunnel.sh" >&2
  exit 1
fi

BIN=/usr/local/bin/cloudflared
METRICS=127.0.0.1:20241
LOG=/var/log/async-tunnel.log

current_host() {
  # cloudflared's metrics server reports the quick-tunnel hostname as {"hostname":"..."}.
  local h
  h="$(curl -fsS -m 2 "http://$METRICS/quicktunnel" 2>/dev/null | sed -n 's/.*"hostname":"\([^"]*\)".*/\1/p' || true)"
  if [ -z "$h" ] && [ -f "$LOG" ]; then
    # Fallback: last quick-tunnel URL printed to the log.
    h="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" 2>/dev/null | tail -1 | sed 's#https://##' || true)"
  fi
  printf '%s' "$h"
}

# ---------- binary ----------
if [ ! -x "$BIN" ]; then
  echo "==> Installing cloudflared" >&2
  tmp="$(mktemp)"
  curl -fsSL -m 120 -o "$tmp" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
  install -m 755 "$tmp" "$BIN"
  rm -f "$tmp"
fi

# ---------- systemd service ----------
cat > /etc/systemd/system/async-tunnel.service <<UNIT
[Unit]
Description=Async backend public HTTPS (Cloudflare quick tunnel)
After=network-online.target async.service
Wants=network-online.target

[Service]
Type=simple
ExecStart=$BIN tunnel --no-autoupdate --metrics $METRICS --logfile $LOG --url http://127.0.0.1:3000
Restart=always
RestartSec=5
# The quick tunnel only makes outbound connections; nothing listens publicly.
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable async-tunnel >/dev/null 2>&1 || true

# Already up and answering through the edge? Keep the same hostname (restarting would change it).
HOST="$(current_host)"
if [ -n "$HOST" ] && curl -fsS -m 10 -o /dev/null "https://$HOST/api/providers" 2>/dev/null; then
  echo "==> Quick tunnel already live" >&2
  echo "https://$HOST"
  exit 0
fi

echo "==> Starting quick tunnel" >&2
systemctl restart async-tunnel

HOST=""
for _ in $(seq 1 40); do
  HOST="$(current_host)"
  if [ -n "$HOST" ]; then break; fi
  sleep 1
done
if [ -z "$HOST" ]; then
  echo "ERROR: cloudflared did not report a quick-tunnel hostname (see: journalctl -u async-tunnel -n 30)" >&2
  exit 1
fi

# Give the edge a few seconds to publish the hostname, then confirm the API answers through it.
for _ in $(seq 1 15); do
  if curl -fsS -m 8 -o /dev/null "https://$HOST/api/providers" 2>/dev/null; then
    echo "==> Quick tunnel live" >&2
    echo "https://$HOST"
    exit 0
  fi
  sleep 2
done
echo "==> Quick tunnel hostname: https://$HOST (API not answering through it yet)" >&2
echo "https://$HOST"
