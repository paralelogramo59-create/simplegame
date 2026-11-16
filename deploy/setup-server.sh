#!/usr/bin/env bash
# Sets up (or updates) the game server on an Ubuntu 22.04/24.04 VM (Oracle Cloud).
# Safe to run again.
#
#   sudo bash setup-server.sh <public-hostname> [source]
#
# [source] is a directory that already holds the code (deploy/ship.sh copies it there),
# or a git URL to clone (default: the GitHub repo, which then has to be public).
#
# <public-hostname> must already resolve to this VM, e.g. 129-151-1-2.sslip.io
# (sslip.io maps the dashed IP to itself, no account needed) or a DuckDNS name.
# Caddy then gets a TLS certificate for it automatically and proxies
# https/wss on 443 to the Colyseus server on port 2567.
#
# Also needed once, in the Oracle Cloud console: the subnet's security list must
# allow ingress TCP 80 and 443 from 0.0.0.0/0. This script opens the VM's own
# firewall (Oracle Ubuntu images reject everything but SSH by default).
set -euo pipefail

HOST=${1:?usage: setup-server.sh <public-hostname> [directory-or-git-url]}
SRC=${2:-https://github.com/paralelogramo59-create/simplegame}
APP_DIR=/opt/simplegame
APP_USER=game
# No package prompts (iptables-persistent, needrestart).
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a

echo "== packages"
apt-get update -y
apt-get install -y curl git rsync ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https iptables-persistent

echo "== swap (VMs under 2 GB only)"
# Gives npm ci room on the 1 GB E2.1.Micro shape.
if [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 2000000 ] && [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Node.js 26"
if ! node --version 2>/dev/null | grep -q '^v26.'; then
  curl -fsSL https://deb.nodesource.com/setup_26.x | bash -
  apt-get install -y nodejs
fi
node --version

echo "== Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "== VM firewall: allow 80 and 443"
# Opened before Caddy is configured, so its first certificate request can succeed.
# Inserted at the top: Oracle images end the INPUT chain with a reject-all rule.
for port in 80 443; do
  iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null     || iptables -I INPUT 1 -p tcp --dport "$port" -m state --state NEW -j ACCEPT
done
netfilter-persistent save

echo "== app user and code"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" "$APP_DIR"
if [ -d "$SRC" ]; then
  rsync -a --delete --exclude node_modules --exclude .git "$SRC"/ "$APP_DIR"/
  chown -R "$APP_USER":"$APP_USER" "$APP_DIR"
elif [ -d "$APP_DIR/.git" ]; then
  # As the owner: git refuses to work as root in a repo another user owns.
  sudo -u "$APP_USER" -H git -C "$APP_DIR" pull --ff-only
else
  sudo -u "$APP_USER" -H git clone "$SRC" "$APP_DIR"
fi
sudo -u "$APP_USER" -H bash -c "cd $APP_DIR && npm ci --include=dev"

echo "== systemd service"
install -m 644 "$APP_DIR/deploy/simplegame.service" /etc/systemd/system/simplegame.service
systemctl daemon-reload
systemctl enable simplegame
systemctl restart simplegame

echo "== Caddy site"
sed "s/__HOST__/$HOST/" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

echo "== done"
echo "Server: https://$HOST"
echo "The first certificate can take a minute. Then: curl -s https://$HOST/  ->  Colyseus <version>"
echo "Build the client with: VITE_SERVER_URL=https://$HOST npm run build -w client"
