#!/bin/bash
# Shared by claim-slot.sh, check-servers.sh and release-slot.sh; source it, don't run it.
# Slot N uses client port 5173+N and API port 5250+N, matching .claude/launch.json.

SLOT_COUNT=3

worktree_root=$(git rev-parse --show-toplevel)
main_root=$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd -P)
worktree_root=$(cd "$worktree_root" && pwd -P)
slots_dir="$main_root/.claude/slots"

client_port() { echo $((5173 + $1)); }
api_port() { echo $((5250 + $1)); }
slot_link() { echo "$slots_dir/worktree$1"; }

# Prints the pids listening on a TCP port; nothing if none.
listeners() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null || true; }

# Prints a process's working directory; nothing if lsof can't read it.
process_cwd() { lsof -a -p "$1" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p'; }

# Succeeds if a directory is this worktree or inside it.
in_worktree() { case "$1/" in "$worktree_root"/*) return 0 ;; *) return 1 ;; esac; }

# For each listener on a port, prints "<pid> <ours|other|unknown> <cwd>".
port_owners() {
  local pid cwd
  for pid in $(listeners "$1"); do
    cwd=$(process_cwd "$pid")
    if [ -z "$cwd" ]; then
      echo "$pid unknown -"
    elif in_worktree "$cwd"; then
      echo "$pid ours $cwd"
    else
      echo "$pid other $cwd"
    fi
  done
}

valid_slot() {
  [[ "$1" =~ ^[1-9][0-9]*$ ]] && (( $1 >= 1 && $1 <= SLOT_COUNT ))
}

# Fails when run from the main checkout: the slots exist so worktrees keep off its ports.
require_worktree() {
  if [ "$worktree_root" = "$main_root" ]; then
    echo "Run this from a worktree under .claude/worktrees/, not the main checkout." >&2
    exit 2
  fi
}

# Prints the slot whose link points at this worktree, if any.
held_slot() {
  local n link
  for ((n = 1; n <= SLOT_COUNT; n++)); do
    link=$(slot_link "$n")
    if [ -L "$link" ] && [ "$(cd "$link" 2>/dev/null && pwd -P)" = "$worktree_root" ]; then
      echo "$n"
      return
    fi
  done
}
