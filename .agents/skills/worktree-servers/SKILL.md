---
name: worktree-servers
description: Use before starting, checking, or stopping the API or client dev servers from a git worktree under .claude/worktrees/ (preview_start from a worktree, the worktree1-3 port slots, a browser check of a branch), and when creating a worktree to run servers in. Also use when reviewing a change to the slot scripts or the worktree configs in .claude/launch.json.
---

# Worktree servers

The author's own servers use the default ports (client 5173, API 5250), and the API's CORS allows
only `DevClientHost`. Each worktree under `.claude/worktrees/` takes a numbered slot with its own
pair of ports, set in `.claude/launch.json` without changing tracked config:

| Slot | Client | API | Configs |
| --- | --- | --- | --- |
| 1 | 5174 | 5251 | `worktree1-server`, `worktree1-client` |
| 2 | 5175 | 5252 | `worktree2-server`, `worktree2-client` |
| 3 | 5176 | 5253 | `worktree3-server`, `worktree3-client` |

**Why the slot link exists.** `preview_start` reads the main checkout's `launch.json` and runs each
config from the main checkout, even after the session's working directory moves into a worktree.
So a slot's configs set `cwd` to `.claude/slots/worktree<N>`, a gitignored symlink in the main
checkout to the worktree that holds the slot. Without the link they fail with `ENOENT`. Before
these configs set `cwd`, they started cleanly on the main checkout's code and looked like success,
which is why step 5 checks.

The scripts below are in this skill's folder, run from the worktree's root, and print what they
did. They're written for macOS.

## Steps

1. **Create the worktree from the integration branch**: `dev`, or the branch the author names for
   the work (`git worktree add -b <branch> .claude/worktrees/<name> <base>`). `EnterWorktree` with
   a `name` branches from `origin/main`, so don't use it for this.
2. **Copy the gitignored server settings without reading them**, and install the client:

   ```bash
   cp -n <main>/server/appsettings.Development.json server/
   npm ci --prefix client
   ```

3. **Claim a slot**: `.agents/skills/worktree-servers/claim-slot.sh`. It skips any slot with a link,
   even a dangling one or one whose ports are free (its owner may be restarting, and two agents
   removing the same dangling link can delete each other's fresh claim), and any slot with a
   listening port. It claims with `ln -sn`, so a race loses cleanly instead of writing a stray link
   into another worktree. The last line it prints is the slot number. If it reports all three held,
   ask the author; only the author removes stale links.
4. **Start the slot's two configs**: `preview_start` with `worktree<N>-server` and
   `worktree<N>-client`, and keep the ids it returns. The server gets `DevClientHost` (the slot's
   client origin) from an environment variable, which beats the JSON file; the client gets
   `VITE_API_URL` the same way and fails rather than moves if its port is taken (`--strictPort`).
   If a server fails to bind because another process took one of the slot's ports, stop what you
   started, then run `release-slot.sh <N>` and `claim-slot.sh` again: the release goes through
   while the port belongs to another directory, and the claim skips that slot. Never stop the
   other process. Past three worktrees, add a slot to `launch.json` in the same pattern and raise
   `SLOT_COUNT` in `slots.sh`.
5. **Check that both servers run this worktree's code** before trusting a result:
   `.agents/skills/worktree-servers/check-servers.sh <N>`. It fails if either port has no listener
   or one running outside this worktree. For the client, a line only your branch has also shows in
   the served source: `fetch("/src/<file>").then(r => r.text())` in the page.
6. **If neither server starts** (no output and no port after a minute), one possible cause is a
   macOS permission prompt for the desktop app's launcher: ask the author to check. Otherwise, or
   meanwhile, run the same two commands from the config in the background from the shell, from the
   worktree's root, and read their output.
7. **Shut down as soon as the browser checks are done**, not at the end of the session: the servers
   hold the slot's ports, a database connection and a build watcher, and the next worktree may need
   the slot. Stop only what this session started: `preview_stop` with the ids from step 4, or the
   background shell jobs you ran. Never kill by port: a listener on your slot may be another
   worktree's healthy server. Start them again if a later change needs another look.
8. **Release the slot** once you're done with it:
   `.agents/skills/worktree-servers/release-slot.sh <N>`. It refuses, leaving the link, if the link
   points at another worktree or a server of this worktree is still listening on the slot's ports.
   It never stops a process. Tell the author the servers are stopped and how to start them; never
   leave them running.

## Database and browser state

Routine checks share the `drug_dev` database. The worktree API runs `Database.Migrate()` on start,
so a branch that adds a migration needs its own database: ask the author for one and point the
slot's server at it with a `ConnectionStrings__Default` environment variable. Each client port is
its own origin, so its `localStorage` workspace and settings are separate from 5173's.

## Checks

When the scripts change, run them from a throwaway worktree against: no slots held; slot 1 held by
a link; slot 1's client port listening with no link; a dangling link; all three held.
`release-slot.sh` must refuse a slot linked to another worktree and a slot of this worktree whose
server is still listening. The recovery case: with this worktree holding slot 1 and another
directory listening on one of its ports, `claim-slot.sh` must say so and exit nonzero,
`release-slot.sh 1` must release without stopping that process, and the next claim must take
slot 2. `check-servers.sh` must fail when the servers were started from the main checkout, and all
three scripts must refuse to run from the main checkout.
