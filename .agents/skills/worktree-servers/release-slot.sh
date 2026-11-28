#!/bin/bash
# Usage: release-slot.sh <slot>
# Removes this worktree's slot link once its servers are stopped. Refuses, leaving the link,
# if the link points elsewhere, or while a server of this worktree (or one whose directory
# can't be read) listens on the slot's ports. A listener from another directory doesn't
# block the release: it isn't ours, and claim-slot.sh skips a slot whose port is busy, so
# this is how to give up a slot another process took. Never stops a process.
set -euo pipefail
source "$(dirname "$0")/slots.sh"
require_worktree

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
others=""
for port in "$(client_port "$slot")" "$(api_port "$slot")"; do
  while read -r pid owner cwd; do
    [ -z "$pid" ] && continue
    case "$owner" in
      other) others+=" $port (pid $pid in $cwd)" ;;
      *) busy+=" $port" ;;
    esac
  done <<< "$(port_owners "$port")"
done
if [ -n "$busy" ]; then
  echo "Refusing: port(s)$busy still listening from this worktree, or from a process whose directory can't be read. Stop the servers you started (preview_stop), then run this again." >&2
  exit 1
fi
if [ -n "$others" ]; then
  echo "Note: another directory's server holds$others; it isn't this worktree's, so it's left running."
fi

rm "$link"
echo "Released slot $slot."
