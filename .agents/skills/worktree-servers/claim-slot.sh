#!/bin/bash
# Claims the first free worktree slot for this worktree and prints its number on the last line.
# A slot is free only if it has no link (even a dangling one) and neither of its ports is
# listening. Exits 1 if all slots are held. Never removes or replaces a link.
set -euo pipefail
source "$(dirname "$0")/slots.sh"
require_worktree

existing=$(held_slot)
if [ -n "$existing" ]; then
  echo "This worktree already holds slot $existing (client $(client_port "$existing"), API $(api_port "$existing"))."
  for port in "$(client_port "$existing")" "$(api_port "$existing")"; do
    while read -r pid owner cwd; do
      [ "$owner" = other ] || continue
      echo "Port $port is taken by pid $pid in $cwd, not this worktree. Run release-slot.sh $existing, then claim again." >&2
      exit 1
    done <<< "$(port_owners "$port")"
  done
  echo "$existing"
  exit 0
fi

mkdir -p "$slots_dir"
for ((n = 1; n <= SLOT_COUNT; n++)); do
  link=$(slot_link "$n")
  client=$(client_port "$n")
  api=$(api_port "$n")
  if [ -L "$link" ] || [ -e "$link" ]; then
    echo "Slot $n: skipped, held by a link to $(readlink "$link")."
    continue
  fi
  busy=""
  [ -n "$(listeners "$client")" ] && busy+=" $client"
  [ -n "$(listeners "$api")" ] && busy+=" $api"
  if [ -n "$busy" ]; then
    echo "Slot $n: skipped, port(s)$busy already listening."
    continue
  fi
  # -n: never follow an existing link. If another agent claimed the slot since the check
  # above, ln fails and we try the next slot instead of writing into its worktree.
  if ln -sn "$worktree_root" "$link" 2>/dev/null; then
    echo "Claimed slot $n: client $client, API $api. Use the worktree$n-server and worktree$n-client configs."
    echo "$n"
    exit 0
  fi
  echo "Slot $n: skipped, another agent claimed it just now."
done

echo "All $SLOT_COUNT slots are held. Ask the author; don't remove another slot's link." >&2
exit 1
