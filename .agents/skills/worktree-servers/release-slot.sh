#!/bin/bash
# Usage: release-slot.sh <slot>
# Removes this worktree's slot link once its servers are stopped. Refuses, leaving the link,
# if the link points elsewhere or either port is still listening. Never stops a process.
set -euo pipefail
source "$(dirname "$0")/slots.sh"

slot=${1:-}
if ! valid_slot "$slot"; then
  echo "Usage: $0 <slot 1-$SLOT_COUNT>" >&2
  exit 2
fi

link=$(slot_link "$slot")
if [ ! -L "$link" ]; then
  echo "Slot $slot has no link; nothing to release."
  exit 0
fi
target=$(cd "$link" 2>/dev/null && pwd -P || readlink "$link")
if [ "$target" != "$worktree_root" ]; then
  echo "Refusing: slot $slot is linked to $target, not this worktree ($worktree_root). Leave it to its owner or the author." >&2
  exit 1
fi

busy=""
for port in "$(client_port "$slot")" "$(api_port "$slot")"; do
  [ -n "$(listeners "$port")" ] && busy+=" $port"
done
if [ -n "$busy" ]; then
  echo "Refusing: port(s)$busy still listening. Stop the servers you started (preview_stop), then run this again." >&2
  exit 1
fi

rm "$link"
echo "Released slot $slot."
