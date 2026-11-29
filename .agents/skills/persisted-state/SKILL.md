---
name: persisted-state
description: Use when adding, changing, or reviewing anything the client saves to localStorage or sessionStorage (a new saved field on a tab, the workspace, pins, Settings, or Standalone Search state), or a change to library/persist.ts, its storage keys, VERSION, or how state is restored on load.
---

# Persisted state

Saving and loading are in `client/src/library/persist.ts`. Each value is written as an envelope
with `VERSION` under `drugpricing.v<VERSION>.<key>`.

## Where each kind of state lives

| State | Storage | Key |
| --- | --- | --- |
| The workspace (tabs, layout) | `localStorage` | `.workspace` |
| Each workspace tab's criteria, detail level, and pins | `localStorage` | `.tab.<tabId>` |
| Standalone Search criteria | `sessionStorage` | `.tab.page-fda`, `.tab.page-nadac` (`STANDALONE_TAB_IDS`) |
| Standalone Search's shared pins | `sessionStorage` | `.search-pins` |
| Settings | `localStorage` | `.settings` |
| The last Search source | `localStorage` | `.last-search-source` |

**The workspace is the only search state kept between visits.** Standalone Search state stays
until the browser tab closes, because a search can reveal a health condition. Settings and the
last source stay in `localStorage` because they reveal nothing about a search. New state that
holds a search term, a result, or a pin goes in a workspace tab or in `sessionStorage`
(`SESSION_KEYS`), never in its own `localStorage` key.

## Steps

1. **Add the field as optional, with a default.** Bump `VERSION` only when old data would be
   misread, since a bump discards everything saved. Tabs saved before criteria existed are read
   into criteria (`legacyNadacCriteria`, `legacyFdaCriteria`) instead of bumping.
2. **Validate it on its own.** Every read is validated field by field with its own default, so one
   bad value (one bad pin) never costs the others. Add the field to its reader; don't validate the
   object as a whole.
3. **Store it so a restore needs no reset.** Anything that resets state when data loads undoes a
   restore. Filters store exclusions, and a search for new terms clears them explicitly
   (`applyNadacSearch`, `applyFdaSearch`).
4. **Follow the save rules.** Tab providers load once on mount and save on every change. Blank
   tabs save nothing. Closing a tab or changing its type removes its state. Failed writes warn once
   with a toast, and a save the caller depends on returns whether it worked (`saveTabState`).
   Selection and system-card collapse state aren't saved.
5. **Keep pruning safe.** `pruneStoredState` deletes every key under an older `VERSION`'s prefix,
   and every `.tab.` key that isn't a workspace tab or a standalone page. State keyed by tab goes
   under `.tab.<tabId>` so it's pruned with its tab; other state gets its own key.
6. **Respect other windows.** When another window writes a value this one didn't,
   `watchOtherWindows` stops this one's writes and asks for a reload; otherwise its older state
   would overwrite the other window's, and pruning would delete the other's tabs. A control that
   depends on writing reads `useWorkspaceReadOnly()` to render and disable itself, since that
   re-renders when the state changes, and checks `isStorageReadOnly()` again when it acts (as
   `AddSearchToWorkspace` does). Settings follow other windows instead (`watchSettings`).
7. **Standalone pins.** `migrateStandaloneSearchState` moved standalone state from `localStorage`
   to `sessionStorage` once. `loadSearchPins` merges legacy standalone pins, and `saveSearchPins`
   clears the old copies only after a successful shared save.

## Checks

- `client/src/library/persist.test.ts`: reading old data without the field (default applies),
  a bad value for the field alone (the rest survives), the round trip, and pruning if a key was
  added. The module keeps state, so each test re-imports it (`loadPage`, which calls
  `vi.resetModules()` and gives fresh in-memory storages); use it rather than importing
  `persist.ts` at the top.
- `npm test` and `npm run lint` in `client/`.
- In the browser: save, reload, and confirm the value comes back; then open a second window,
  change something there, and confirm the first goes read-only.
