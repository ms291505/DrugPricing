# AGENTS.md split and project skills

## Context

`AGENTS.md` is 482 lines and 5,028 words, and every agent session loads all of it, whether the
work touches the client, the server, or the ETL. About two thirds of it is client detail
(Workspace, Standalone Search, data rules, UI conventions, and persistence take 230 lines), and
the worktree runbook alone is 61 lines. Much of the client text narrates the implementation:
which hook refines what, how a cache is keyed, and the order of steps inside a function. An
agent can read that from the code, and the text goes stale when the code changes.

What's true today:

- The root `CLAUDE.md` imports `AGENTS.md`. There are no nested `AGENTS.md` or `CLAUDE.md` files
  and no skills directory. `.claude/launch.json` is tracked, and `.claude/slots/` is gitignored.
- Several agents read the same skill format: the Agent Skills open standard, one folder per skill
  with a `SKILL.md` whose YAML frontmatter holds `name` and `description`. They look for it in
  different folders. `.agents/skills/` is the one most of them share, and Claude Code reads only
  `.claude/skills/` (see "Where skills live").
- `client/CHARTS.md` and `client/RESULTS.md` already hold chart, card, table, and price activity
  rules. `AGENTS.md` repeats some of them (pinned snapshots, price activity).
- The README covers setup, the development commands, and deployment. It doesn't mention
  `docker compose up -d`, `npm run dev:phone`, or which production settings live on the Pi outside
  the repo.
- `AGENTS.md` mentions the Pi's configuration only for one symptom: check the client's
  `.env.production` "when a deploy calls the wrong API".
- The "Known rough edges (fair game for review)" heading contradicts the line under it, which
  says not to report backlog items as new findings.

This plan splits the guidance into three layers by when an agent needs it, turns four
procedures into skills, and moves the accessibility and theme rules into two more. Skills are
stored so any agent that supports the standard finds them, and any agent that doesn't can still
open them by path. Behavior of the app doesn't change.

## Decisions

### The sorting test

Each rule goes where it will be loaded when it's needed. The test is: would an agent break this
rule without reading the code first?

- **Yes, from any part of the repo:** it stays in the root `AGENTS.md`. Example: never record a
  search term on the server.
- **Yes, but only while editing the client:** it goes to `client/AGENTS.md`. Example: code inside
  a tab must not read the panes or the drawer state.
- **Yes, but only while doing one kind of change:** it goes to that change's skill. Example: a new
  persisted field is optional with a default, and `VERSION` is bumped only when old data would be
  misread.
- **No, the code shows it:** it's deleted from the guides. If the code has no comment explaining
  it and the reason isn't obvious, the implementation adds one beside the code. Example: the
  order of steps in `addSearchTab`.

Dated decisions ("a labeler alone is never a search, decided 2026-11-27") stay as one-liners
wherever their area lands, so agents stop proposing them again. Their reasoning can be cut.

Line counts are an outcome, not a target. The expected result is about 170 lines for the root
and about 170 for the client file.

### Three layers

1. **Root `AGENTS.md`**, always loaded. It holds orientation, cross-cutting invariants, server and
   ETL rules, branching, and a table that names each skill and when to use it.
2. **`client/AGENTS.md`**, with a `client/CLAUDE.md` that imports it the same way the root
   `CLAUDE.md` does. Claude Code loads a subdirectory's `CLAUDE.md` when it reads files in that
   directory, so client rules arrive with client work and stay out of server and ETL work. Other
   agents that read `AGENTS.md` files by working directory only load it when started in `client/`,
   so the root file links to it by path and says to read it before editing the client.
3. **Skills** in `.agents/skills/<name>/SKILL.md`. An agent that supports skills loads one when its
   description matches the task. The root table names every skill's `SKILL.md` path, so an agent
   that doesn't load skills, or misses a match, can still open it.

The server and ETL get no nested files. They're small enough that splitting them would save
little, and work that crosses layers should see their rules.

### Where skills live

The skills follow the Agent Skills open standard, so one copy serves every agent that supports
it. Per each agent's official docs (checked 2026-11-28, in the first implementation PR), the
agents look in these project folders:

| Agent | Project folders it reads |
| --- | --- |
| Codex | `.agents/skills/`, from the working directory up to the repo root |
| GitHub Copilot in VS Code | `.github/skills/`; `.agents/skills/` through its Codex integration, and `.claude/skills/` and `.agents/skills/` in its deprecated local sessions |
| Gemini CLI | `.gemini/skills/` or its alias `.agents/skills/` |
| Cursor | `.agents/skills/`, `.cursor/skills/`, and for compatibility `.claude/skills/` and `.codex/skills/` |
| Claude Code | `.claude/skills/`, and a skill folder in it may be a symlink |

- **The skills live in `.agents/skills/<name>/`.** It's the folder most agents share, and it isn't
  named after one of them.
- **`.claude/skills` is a tracked symlink to `../.agents/skills`**, so Claude Code finds the same
  files without a second copy that could drift. The Mac and the Pi handle symlinks; a Windows
  checkout would need git's symlink support turned on. Whether Claude Code follows a symlinked
  skills folder is checked first in the first implementation PR. If it doesn't, the fallback is
  one symlink per skill folder, and then a copy kept in sync by a check in CI.
- **Frontmatter uses only the standard fields**, `name` and `description`. Some fields are specific
  to one agent, and a skill that uses them can behave differently elsewhere.
- **Scripts live inside the skill's folder** and the skill names them by path from the repo root
  (`.agents/skills/worktree-servers/claim-slot.sh`), which works the same for every agent.
- **The root table is the fallback.** A skill is a Markdown file, so an agent that doesn't support
  skills follows the root `AGENTS.md` table to the file it should read. That table, more than any
  folder, is what keeps the skills from depending on one agent.

Before the first implementation PR, the paths above are checked against each agent's official
docs, and the table is corrected if they've changed.

### Wording changes

- The opening line becomes "the entry point for project guidance", since the file links to other
  guides. Each rule has one home, and the other files link to it rather than repeating it.
- "Known rough edges (fair game for review)" moves to `docs/future-work.md` as backlog entries.
  The root keeps one review rule: don't report a backlog item as a new finding, but do report it
  when a change makes it worse or adds a regression.

## Root `AGENTS.md`

The new root file, in order:

1. **What this project is.** The current five-part list, shortened to one line per part, and the
   note that it's a learning project and agents should lead where the author asks.
2. **Where guidance lives.** The style guide, `docs/plans/`, `docs/reviews/`, `docs/content/`, and
   `docs/future-work.md`, plus `client/AGENTS.md` ("read before editing or reviewing `client/`"),
   `client/CHARTS.md`, `client/RESULTS.md`, and the skills table.
3. **Privacy.** One section that collects the rules about search terms across layers: never
   recorded on the server, searches are POSTs, labeler matching happens in the browser, Standalone
   Search state stays in `sessionStorage`, and the workspace is the only search state kept between
   visits.
4. **Data rules for every layer.** API dates are calendar days. There's never one price per NDC per
   date. NADAC NDCs are stored without leading zeros, the FDA join supplies dashed codes, and a
   dashed code is never rebuilt. `ProductNdc` is the FDA product key, never `ProductId`. Every FDA
   query filters `DelistedAt == null`.
5. **Server.** One line on layering (`Endpoints/` → `Services/` → `Data/Repositories/`). Every
   search counts its rows before loading and refuses past `SearchLimits.MaxRows`. Every
   `EF.Functions.ILike` on a term goes through `LikePattern`. Labelers are groups, picks only narrow
   a name search (decided 2026-11-27), and `LabelerGroups.Normalize` and `normalizeLabeler` change
   together. NADAC NDC normalization and the 5 to 11 digit rule. A fresh database needs `pg_trgm`.
   `NdcExcludeFlag` and `FdaPackageSearchResult.cs` are unused. Dev settings, indentation, and the
   three commands. The endpoint list is cut to the ones whose shape isn't obvious from
   `Endpoints/`.
6. **ETL.** Connection ownership and the single commit, `test_connection` borrowing its
   connection, the parsing rules in two lines, FDA duplicates (filter on `product_ndc`), keeping
   `models.py` in sync with `server/Models/`, and `NADAC_FILTER_BEFORE_INSERT`. Scheduling links
   to the README.
7. **Conventions across layers.** NADAC types in four files, duplicated minimum lengths and labeler
   code limits, the cache `SetList` and `Size` rule, the secrets rule, and the directories not to
   search.
8. **Branching and deployment.** PRs go to `dev`, never `main`. No agent ever accesses the Pi: no
   SSH, no commands, and no reading its files, logs, or cron output. Deploys happen only when the
   author merges to `main`, and anything on the Pi is checked by asking the author. When
   diagnosing a problem that production could cause, say so, and ask the author to check the
   specific setting or service. To make that possible, the section lists what lives on the Pi
   outside the repo, which the README doesn't: the client's `.env.production` (copied in at build
   time from `/home/ghrunner/config/drugpricing-client/`), the server's kept `appsettings.json`
   and `PG*` variables, the `drugpricing` service, and the ETL's cron job and its log. Deploys link
   to the README.
9. **Worktrees.** One trigger line ("before starting any server from a worktree, use the
   `worktree-servers` skill"), plus the rules that protect other sessions: claim a slot before
   starting servers, a branch with a migration needs its own database, stop only what you started,
   never kill by port, and shut servers down when the browser checks are done.
10. **Skills.** A table with each skill's name, its `.agents/skills/<name>/SKILL.md` path, and when
    to use it, introduced by one line: an agent that doesn't load skills reads the file named in
    the table before doing that kind of work.
11. **Reviews.** The review rule from "Wording changes" and a link to the backlog.

## `client/AGENTS.md`

It keeps the client rules an agent breaks without reading the code, and deletes the narration.

- **Map.** `src/` folders and feature folders, about ten lines. Each search page is its panel, its
  results, and `PinnedSection`, and a results page's charts read a `ChartSource`.
- **Workspace.** A workspace always has a tab. Imports stay acyclic and provider modules stay
  component-only. A tab switch must not re-render hidden tabs: the narrow hooks, what a tab or
  drawer row may read, and the `memo` rule. Hidden panes share one grid cell with
  `content-visibility: hidden`. Tab titles follow the search until the user renames the tab, and
  only the search panels read the tab list.
- **Standalone Search.** Each source stays mounted after its first visit. Bare addresses show
  Welcome. The NADAC handoff is the only thing that changes NADAC's draft. One pin provider wraps
  the two sources and never the workspace. Add search to workspace copies applied criteria with
  fixed dates (decision about the caption, 2026-11-27, kept as one line).
- **Search behavior.** The user-visible contract: only text terms wait for Search, everything else
  applies at once, Search is disabled while the terms are the search on screen, and Clear search
  resets the fields but keeps pins, the tab, and the detail level. Panel layout follows the panel's
  width, never the window's, and a new arrangement is a new `SearchPanelLayout`. Dates default to
  the last `DEFAULT_NADAC_SEARCH_MONTHS` and are the window for the whole page. Toasts show only
  while their page is on screen. React Query doesn't refetch on focus or reconnect. The field
  mechanics move to the `add-search-field` skill.
- **Charts.** Never two pricing units on one axis or in one figure, the axis exaggeration limit,
  and pinned items are snapshots. Each links to `CHARTS.md` instead of repeating it.
- **UI conventions.** JSX parentheses, same behavior on every screen, the global modal, Help topic
  IDs, and where new preferences go.
- **Accessibility and theme, as invariants with triggers.** Most component edits touch one or both,
  and a skill can be missed, so each keeps its one-line rule here with a pointer to its skill: "UI
  meets WCAG 2.2 Level AA; before adding or changing a control, focus handling, a status message,
  or a touch target, use the `accessibility` skill" and "every color is written only in
  `src/theme.ts`, and components use palette roles; before adding a color, a role, or a chart
  series color, or retheming, use the `theme` skill". The two touch rules ESLint can't check (no
  focusing a text field from code unless `fromKeyboard(event)`, and the 44px targets on narrow
  layouts) stay here too, because they're easy to break in a small edit that no one would think of
  as accessibility work.
- **Persistence.** The keys, field-by-field validation, the read-only rule for several windows, and
  "anything that resets state when data loads undoes a restore". The steps for adding or changing
  a saved field move to the `persisted-state` skill.
- **Commands and testing.** The npm commands, the phone check in the iOS Simulator, and that tests
  run in Node with `TZ=America/Chicago`.

## Skills

Each skill's description names the work that should load it, in the words an agent or the author
would use, and says it applies to reviewing that kind of change as well as making it ("use when
adding, changing, or reviewing a search filter"). Each one ends with the checks to run. The root
table's trigger lines say "before doing or reviewing" for the same reason.

### `worktree-servers`

Replaces the 61-line runbook. It covers creating the worktree from `dev`, copying the server
settings without reading them, picking and claiming a slot, starting the servers with
`preview_start` using that slot's configs, checking that they run the worktree's code, the
background-shell fallback, a separate database for migrations, and shutting down and releasing the
slot. It also keeps the reasons that matter when something fails: `preview_start` runs from the
main checkout, so a missing slot link gives `ENOENT`, and configs without `cwd` once ran the main
checkout's code and looked like success.

Three scripts in the skill's folder do the parts that are easy to get wrong by hand. They're
written for macOS (BSD tools), and they print what they did.

- `claim-slot.sh` checks each slot in order, skips any slot with an existing link (even a dangling
  one), skips a slot if either port is listening, claims the first free one with `ln -sn`, and
  prints the slot number. With all three held, it exits nonzero and says to ask the author.
- `check-servers.sh <slot>` finds the listener on each of the slot's ports and prints its working
  directory, and fails if either one isn't inside this worktree.
- `release-slot.sh <slot>` checks first and removes last. It refuses, leaving the link in place, if
  the link doesn't point at this worktree or if either of the slot's ports is still listening, and
  says which. Only when both checks pass does it remove the link. It never stops a process.

Stopping servers stays a tool call (`preview_stop` with the ids `preview_start` returned), since a
script can't tell which listener this session started.

### `add-search-field`

For adding or changing a NADAC or FDA search field or filter. It covers deciding whether the field
is a load field (`nextLoad`) or a refine field, storing exclusions rather than selections,
clearing them in `apply*Search`, from-results options (`*FilterOptions`) and the "(N hidden)"
counts, `hiddenResultsHint`, where the field goes in More filters (`FilterGroup`,
`moreFiltersLayout`), reading tabs saved before the field existed (`legacy*Criteria`), and Clear
search. FDA specifics: dates widen and snap (`widenToAsOfDates`, `fdaShownDates`), Labeler picks
apply at once through `fdaLoadHolds` and `matchesLabelerCodes`, and the Price activity rules
(fixed field, all five categories listed, judged over the shown dates). It ends with the unit tests
to add in `src/library/`.

### `add-server-search`

For a new search endpoint or repository query. It covers a POST with a JSON body, never a term in
the URL or a log, the bounded count and load in one `REPEATABLE READ` transaction over one query
builder, `LimitedRows<T>`, the 422 `too-many-rows`, `LikePattern`, passing the
`CancellationToken` down, caching through `SetList` with its own `CacheKeys` key and a `Size`, the
`DelistedAt` filter, the matching minimum lengths in the client, and showing a refusal as
`TooManyRowsNotice`. The privacy and `LikePattern` rules also stay in the root, because other edits
can break them.

### `persisted-state`

For adding or changing anything saved to `localStorage` or `sessionStorage`. It covers when to bump
`VERSION` (only when old data would be misread), optional fields with defaults, field-by-field
validation, `pruneStoredState`, which storage each kind of state uses and why, blank tabs saving
nothing, the read-only behavior with several windows, and restoring without a reset on data load.
It ends with the `persist.test.ts` cases to add, including its per-test re-import.

### `accessibility`

For adding or changing any control, dialog, menu, status message, focus behavior, or layout that
changes on narrow screens. It holds the current UI conventions' accessibility rules in full and
turns them into a checklist: start from semantic HTML and MUI's keyboard and focus behavior, give
every control an accessible name and visible focus, keep a logical navigation order, announce
status through an always-mounted `role="status"` line without moving focus, and add custom focus
handling only for a specific usability problem, with a comment saying why. Touch rules: no
focusing a text field from code unless `fromKeyboard(event)` or the user asked to type, no
`event.currentTarget.focus()` in click handlers, hover styles inside `@media (hover: hover)`, open
and selected states with their own look, and targets of at least 24px, 44px on narrow layouts. It
points to the helpers in `Components/ui/focus.ts`. Its checks are the keyboard pass (can you tell
where you are and continue), a screen reader pass where the change announces something, and the
iOS Simulator for taps, sticky hover, and the on-screen keyboard, with a note that the Simulator
has no VoiceOver.

### `theme`

For adding a color or palette role, choosing chart series colors, or retheming. It covers
`src/theme.ts` as the only place a color is written: each color named once in `COLORS`, mapped to
MUI roles, and the two custom roles, `palette.chart` (series, `rise`, `drop`) and
`palette.inverse`. It covers reading roles in components (`sx` strings, `useTheme`, never
importing `theme`), the two themes and the `colorMode` setting, pinned charts redrawing stored
series colors through `themedSeriesColor`, corners from `BORDER_RADIUS`, and the retheming steps at
the top of `theme.ts`. Its checks are `npm run lint` (which rejects colors outside `theme.ts`),
`npm test`, contrast for new text and series colors in both themes, and a look at a pinned chart
in each theme.

### Not now

Help topics and ETL changes are small enough to stay as rules in their guides. A skill for either
is worth adding if that work comes up often. `docs/future-work.md` gets one line listing them.

## Implementation

Three PRs against the integration branch in use (`coordinated-work` today), in this order, so
each one can be checked alone. Between PRs, every rule stays reachable: a PR that removes
guidance adds its destination file, and the link that leads an agent to it, in the same PR. No
PR leaves a rule waiting for a later one.

1. **Skills folder and `worktree-servers`.** Check the agents' skill paths against their official
   docs. Add `.agents/skills/` and the `.claude/skills` symlink, and confirm Claude Code loads a
   skill through it before going further. Then add the skill and its three scripts, replace the
   runbook in `AGENTS.md` with the trigger line and the shared-resource rules, and start the root
   skills table with this one row. This is the largest single saving and the only part with code.
2. **Client split and the client skills.** Add `client/AGENTS.md` and `client/CLAUDE.md`, move
   the client sections, and trim them by the sorting test. Every client destination is created
   here: `add-search-field`, `persisted-state`, `accessibility`, and `theme`, each with its row in
   the root skills table and its trigger line in `client/AGENTS.md`. Add the root's pointer to
   `client/AGENTS.md` ("read before editing or reviewing `client/`"). Revise the root `CLAUDE.md`,
   which says all guidance is in the root `AGENTS.md` and to record new knowledge there: it should
   say the root `AGENTS.md` is the entry point and that new guidance goes to the file that owns it
   (the root, `client/AGENTS.md`, a skill, `CHARTS.md`, or `RESULTS.md`). Remove text that repeats
   `CHARTS.md` or `RESULTS.md`, and add code comments where a deleted explanation isn't obvious
   from the code.
3. **`add-server-search` and the root rewrite.** Add `add-server-search` and its table row, rewrite
   the root in the order above, move the rough edges to the backlog, add the README's two missing
   commands, and update `docs/README.md`.

Each PR description includes an inventory: every rule in the text it removes (one row per bullet
or sentence that states a rule), with where it went (root, client file, a skill, a code comment,
the README, or the backlog) or why it was deleted. A rule with no destination and no reason is a
bug in the PR.

## Verification

- **Nothing lost.** A reviewer checks the inventory against the removed text, and spot-checks a few
  destinations.
- **Nested loading.** In a fresh Claude Code session started at the repo root, ask for a client
  edit and confirm `client/CLAUDE.md` is loaded once a client file is read. Ask for a server edit
  and confirm it isn't.
- **Skill matching.** In fresh sessions, try prompts written the way the author would, for example
  "add a Route filter to FDA search", "start the servers for this worktree", "add an endpoint to
  search by ingredient", "save the chart style per tab", "add a close button to the price change
  dialog", and "make the drop color darker". Add review prompts from a session started at the repo
  root, for example "review this branch's new FDA filter" and "review the storage change in this
  PR", and confirm they load `client/AGENTS.md` and the matching skill. Confirm each prompt loads
  its skill, and reword descriptions until they do.
- **Other agents.** In Codex, or another agent that reads `.agents/skills/`, try two of the same
  prompts and confirm it finds the skill. In an agent without skill support, confirm it follows the
  root table to the right `SKILL.md`.
- **Symlink.** On a fresh clone, confirm `.claude/skills` is a symlink and not a copied folder, and
  that Claude Code lists the skills.
- **Scripts.** Run `claim-slot.sh` with no slots held, with slot 1 held by a link, with slot 1's
  client port held but no link, with a dangling link, and with all three held. Run
  `release-slot.sh` against a slot linked to another worktree, and against this worktree's slot
  while one of its servers is still listening, and confirm both refuse and leave the link. Run
  `check-servers.sh` with the servers started from the main checkout and confirm it fails.
- **End to end.** Follow `worktree-servers` from a new worktree through a browser check and
  shutdown, and confirm the ports are free and the link is gone.

## Open questions

- Cursor's docs now list `.agents/skills/`, so it needs no symlink (settled 2026-11-28).
- Copilot's current agent reads `.github/skills/`; only its Codex integration and its deprecated
  local sessions read `.agents/skills/`. Should the repo add a `.github/skills` symlink, or leave
  Copilot to the root table?
