#!/usr/bin/env bash
# For a VM set up from a git clone (public repo): pulls the latest code and restarts.
#   sudo bash /opt/simplegame/deploy/update-server.sh
# A VM set up with deploy/ship.sh is updated by running ship.sh again instead.
set -euo pipefail
cd /opt/simplegame
sudo -u game -H git pull --ff-only
sudo -u game -H npm ci --include=dev
systemctl restart simplegame
systemctl --no-pager status simplegame | head -5
