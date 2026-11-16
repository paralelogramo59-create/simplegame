#!/usr/bin/env bash
# One-time setup of the game server on a fresh Ubuntu 22.04/24.04 VM (Oracle Cloud).
#
#   sudo bash setup-server.sh <public-hostname> [repo-url]
#
# <public-hostname> must already resolve to this VM, e.g. 129-151-1-2.sslip.io
# (sslip.io maps the dashed IP to itself, no account needed) or a DuckDNS name.
# Caddy then gets a TLS certificate for it automatically and proxies
# https/wss on 443 to the Colyseus server on localhost:2567.
#
# Also needed once, in the Oracle Cloud console: the subnet's security list must
# allow ingress TCP 80 and 443 from 0.0.0.0/0. This script opens the VM's own
# firewall (Oracle Ubuntu images reject everything but SSH by default).
set -euo pipefail

HOST=${1:?usage: setup-server.sh <public-hostname> [repo-url]}
REPO=${2:-https://github.com/paralelogramo59-create/simplegame}
APP_DIR=/opt/simplegame
APP_USER=game

echo "== packages"
apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https iptables-persistent

echo "== Node.js (current LTS)"
curl -fsSL https://deb.nodesource.com/setup_lts.x | bash -
apt-get install -y nodejs
node --version

echo "== Caddy"
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -y
apt-get install -y caddy

echo "== app user and code"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$APP_USER"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO" "$APP_DIR"
fi
chown -R "$APP_USER":"$APP_USER" "$APP_DIR"
sudo -u "$APP_USER" bash -c "cd $APP_DIR && npm ci --include=dev"

echo "== systemd service"
install -m 644 "$APP_DIR/deploy/simplegame.service" /etc/systemd/system/simplegame.service
systemctl daemon-reload
systemctl enable --now simplegame
systemctl restart simplegame

echo "== Caddy site"
sed "s/__HOST__/$HOST/" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "== VM firewall: allow 80 and 443"
for port in 80 443; do
  iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null \
    || iptables -I INPUT 5 -p tcp --dport "$port" -m state --state NEW -j ACCEPT
done
netfilter-persistent save

echo "== done"
echo "Server: https://$HOST  (check: curl -s https://$HOST/ should answer)"
echo "Build the client with: VITE_SERVER_URL=https://$HOST npm run build -w client"
