#!/usr/bin/env bash
# One-time setup (as root):  bash /opt/shine/deploy/contabo/install-auto-update.sh
# After this, every push to GitHub goes live on its own within a few minutes.
# Turn it off: systemctl disable --now shine-auto-update.timer
set -euo pipefail
DIR=${DIR:-/opt/shine}
cat > /etc/systemd/system/shine-auto-update.service <<EOF
[Unit]
Description=Update Shine from GitHub when there is a new commit
After=network-online.target docker.service
[Service]
Type=oneshot
ExecStart=/bin/bash $DIR/deploy/contabo/auto-update.sh
TimeoutStartSec=30min
EOF
cat > /etc/systemd/system/shine-auto-update.timer <<'EOF'
[Unit]
Description=Check GitHub for Shine updates every 2 minutes
[Timer]
OnBootSec=3min
OnUnitInactiveSec=2min
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now shine-auto-update.timer
systemctl list-timers shine-auto-update.timer --no-pager
echo "Auto-update is on. Logs: journalctl -u shine-auto-update -f"
