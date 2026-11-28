#!/bin/bash
# Usage: check-servers.sh <slot>
# Prints the working directory of each listener on the slot's two ports, and fails unless
# every one is inside this worktree (a config without the slot's cwd once ran the main
# checkout's code and looked like success).
set -euo pipefail
source "$(dirname "$0")/slots.sh"
require_worktree

slot=${1:-}
if ! valid_slot "$slot"; then
  echo "Usage: $0 <slot 1-$SLOT_COUNT>" >&2
  exit 2
fi

status=0
for port in "$(api_port "$slot")" "$(client_port "$slot")"; do
  owners=$(port_owners "$port")
  if [ -z "$owners" ]; then
    echo "Port $port: nothing listening."
    status=1
    continue
  fi
  while read -r pid owner cwd; do
    if [ "$owner" = ours ]; then
      echo "Port $port: pid $pid runs in $cwd (this worktree)."
    else
      echo "Port $port: pid $pid runs in $cwd, NOT this worktree ($worktree_root)."
      status=1
    fi
  done <<< "$owners"
done
exit $status
