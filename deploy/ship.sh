#!/usr/bin/env bash
# Run on the dev PC (Git Bash): copies the committed code (HEAD) to the VM and runs
# deploy/setup-server.sh there. Works with a private repo; run it again to ship an update.
#
#   bash deploy/ship.sh <ssh-key-file> <user@vm-ip> <public-hostname>
#   bash deploy/ship.sh ~/Downloads/ssh-key.key ubuntu@129.151.1.2 129-151-1-2.sslip.io
set -euo pipefail
USAGE="usage: ship.sh <ssh-key-file> <user@vm-ip> <public-hostname>"
KEY=${1:?$USAGE}
TARGET=${2:?$USAGE}
HOST=${3:?$USAGE}
SSH=(ssh -i "$KEY" -o StrictHostKeyChecking=accept-new "$TARGET")

# autocrlf off: the archive keeps the repo's LF line endings for the Linux side.
git -c core.autocrlf=false archive --format=tar.gz HEAD   | "${SSH[@]}" 'rm -rf ~/simplegame-src && mkdir ~/simplegame-src && tar -xzf - -C ~/simplegame-src'
"${SSH[@]}" "sudo bash ~/simplegame-src/deploy/setup-server.sh '$HOST' ~/simplegame-src"
