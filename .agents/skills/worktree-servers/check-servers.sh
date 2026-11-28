#!/bin/bash
# Usage: check-servers.sh <slot>
# Prints the working directory of each listener on the slot's two ports, and fails unless
# every one is inside this worktree (a config without the slot's cwd once ran the main
# checkout's code and looked like success).
set -euo pipefail
source "$(dirname "$0")/slots.sh"

slot=${1:-}
if ! valid_slot "$slot"; then
  echo "Usage: $0 <slot 1-$SLOT_COUNT>" >&2
  exit 2
fi

status=0
for port in "$(api_port "$slot")" "$(client_port "$slot")"; do
  pids=$(listeners "$port")
  if [ -z "$pids" ]; then
    echo "Port $port: nothing listening."
    status=1
    continue
  fi
  for pid in $pids; do
    cwd=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
    case "$cwd/" in
      "$worktree_root"/*)
        echo "Port $port: pid $pid runs in $cwd (this worktree)." ;;
      *)
        echo "Port $port: pid $pid runs in ${cwd:-an unknown directory}, NOT this worktree ($worktree_root)."
        status=1 ;;
    esac
  done
done
exit $status
