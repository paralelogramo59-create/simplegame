#!/usr/bin/env bash
# Pulls the latest code on the VM and restarts the game server.
#   sudo bash /opt/simplegame/deploy/update-server.sh
set -euo pipefail
cd /opt/simplegame
sudo -u game git pull --ff-only
sudo -u game npm ci --include=dev
systemctl restart simplegame
systemctl --no-pager status simplegame | head -5
