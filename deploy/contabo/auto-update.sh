#!/usr/bin/env bash
# Runs every 2 minutes from shine-auto-update.timer: when GitHub has a new commit on the Shine branch,
# brings the server up to date with update.sh. Nothing happens when nothing changed.
# Logs: journalctl -u shine-auto-update -n 50
set -euo pipefail
BRANCH=${BRANCH:-feat/gen-z-look}
DIR=${DIR:-/opt/shine}
exec 9>/run/shine-auto-update.lock
flock -n 9 || exit 0   # an update is still running
cd "$DIR"
remote=$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)
[ -n "$remote" ] || { echo "GitHub not reachable"; exit 0; }
[ "$remote" = "$(git rev-parse HEAD)" ] && exit 0
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Not updating: files in $DIR were changed by hand (git status). Commit or undo them first."; exit 1
fi
echo "New commit $remote on $BRANCH: updating"
BRANCH="$BRANCH" bash deploy/contabo/update.sh
