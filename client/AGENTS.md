# Client AGENTS

Rules for editing or reviewing `client/`, kept to the ones that are easy to break without reading
the code first. The root [AGENTS.md](../AGENTS.md) holds the rules for every layer, and its
[Skills](../AGENTS.md#skills) table lists the procedures for one kind of change. Chart and card
rules are in [CHARTS.md](CHARTS.md), and result tables and price activity are in
[RESULTS.md](RESULTS.md).

## Map

`src/App.tsx` (router, theme, React Query, global providers) · `src/shell/` (every destination in
`AppRoutes.tsx`; the bar, grid, and pages that stay mounted in `AppShell.tsx`) · `src/api/`
(calls; `types.ts` maps wire types to domain types, including date strings to `Date`) ·
`src/library/` (domain types and pure logic, unit tested) · `src/hooks/` · `src/Context/` (global
and per-tab state; per-tab provider stacks in `TabProviders.tsx`) · `src/theme.ts` (every color) ·
`src/library/constants.ts`.

Every context lives in `src/Context/`, even one with a single provider and reader such as
`pageVisibility.ts`, so others can find and reuse it.

Feature folders in `src/Components/`: `Workspace/` (the primary UI), `NadacSearch/`, `FdaSearch/`,
`StandaloneSearch/` (the host of the two `/search` pages), `SearchPanel/` and `ResultsSection/`
(the frames and fields both search pages are built from), `Charts/`, `ExplorerGrid/` (the card system both pages share), `ResultTables/`, plus supporting
UI. Each search page is its panel (`*SearchPanel`), its results (`*Results`, in a
`ResultsSection`), and `PinnedSection`. A results page's charts read a `ChartSource` (its shown
prices, loaded prices, origin, colors, and dates at one series level). NADAC has one; FDA has two,
its detail level and packages, and price change lists always take the package one.

**Search pages need a search provider and a pin provider above them,** under the app's global
providers:

| Host | FDA path | NADAC path |
| --- | --- | --- |
| Standalone, inside `StandalonePinsProvider` | `StandaloneFdaProvider` → `FdaSearch` | `StandaloneNadacProvider` → `NadacSearch` |
| Workspace, inside `TabInstance` | `FdaTabProvider` → `FdaSearch` | `NadacTabProvider` → `NadacSearch` |

- The tab providers supply the search and the tab's pins. The standalone ones supply only the
  search, and inherit the shared pins.
- Standalone passes `pinnedSection={null}` and places one shared section below the sources.
  Workspace pages omit the prop and render their own. Pin actions need a pin provider even when the
  section is hidden.
- A hook reads the providers above the component that calls it, so set up providers in one
  component and call the search hooks in a child. `useFdaSearchContext` and
  `useNadacSearchContext` throw an error naming the missing provider. A blank tab has pins but no
  search.

**Each page reads its search once,** in `useFdaSearchPage` or `useNadacSearchPage`, and passes it
down as groups: `panel`, `results`, the standalone action's props, and `feedback`, what the page
itself says about the search.

- **Nothing below the page reads the search context or its query.** The results, tables, detail
  level, intro, and chart source and origin hooks take that data as props, so rows can't be paired
  with another search's status, selection, or labels. A new child takes what it needs from its
  group; add the field there if it's missing. The panel still reads the tab list, for its title.
- **What has to happen whichever part is on screen belongs to the page or the provider.** The page
  keeps the error and result toasts mounted, takes FDA's handoff (`useNadacOffer`), and corrects a
  NADAC tab's title when the rules arrive (`NadacTitleCorrection`).
- `results` keeps its identity until something in it changes, so typing a draft or renaming a tab
  doesn't re-render the memoized results. Add only what the results use.
- `StandaloneAction` is a component, not an element: the page renders it with the criteria, the
  dates asked for, FDA's detail level, and whether the search loaded.

**A host can arrange the panel and results itself** with the page's `renderLayout`, which gets
`panel` and `results` for the components each folder also exports (`FdaSearchPanel`, `FdaResults`,
`NadacSearchPanel`, `NadacResults`). Without it the page stacks them. The examples are in each
folder's `index.ts`.

- Keep the provider and page mounted while switching parts. A part that unmounts loses its own
  state (see [What stays in memory](#what-stays-in-memory)); a host that needs the panel's draft or
  the results' charts mounts both and hides one.
- The page shows its toasts outside the callback, and pins stay in `pinnedSection`. A refusal shows
  once: in the results when stacked, or above the callback's output (`results.refusal` is then
  undefined, and the results mount no notice).

When results are missing:

- **No results section:** the results render nothing while `load` is null. There is no valid
  search, or app-init hasn't settled (`waiting` is true after a Search pressed before then).
- **An empty table after a successful search:** follow the page's `data` through the refined view
  (`useRefined…Search`) to the rows. `view.hidden` counts what the filters took out; if it's zero,
  compare the dates (`requested`) with the response.

`Collection/` is a proof of concept: a registered tab type the tab creator doesn't offer (see
"Workspace redo" in [docs/future-work.md](../docs/future-work.md)).

## Routes and the shell

- **Every destination is in the route list in `shell/AppRoutes.tsx`,** redirects and the pages
  that stay mounted included. The entries for those pages (`/workspace`, `/search/:source`) draw
  nothing: `AppShell` keeps the pages mounted and shows the one on screen, each in a `KeptPage`
  that holds its visibility and scroll position.
- **A new ordinary page goes inside the `OrdinaryPage` route,** which gives it row one of the
  shell's grid. Don't put that box around the whole list: empty, it would cover a kept page. A page
  that opens at its top also goes in `AppShell`'s scroll reset.
- **Opening Help directly mounts no workspace,** so it restores and prunes nothing. The first visit
  to any other page mounts the shell, which then stays on every route, Help included.

## Workspace

`WorkspaceContext` owns the tabs, `layoutMode`, and `paneAssignment`; `TabInstance` renders a
tab's provider and page from `library/tabTypeRegistry.ts`. Hidden tabs stay mounted.

- **A workspace always has a tab.** Startup falls back to one blank tab, closing the only tab
  leaves a blank one, and Clear workspace starts over with one blank tab and deletes every tab's
  saved state. Clear workspace takes two clicks (`ui/ConfirmButton`).
- **Keep imports acyclic and provider modules component-only**, or dev hot updates break.
  `tabTypeRegistry.ts` imports every page, so `library/tabType.ts` imports no components. The
  workspace contexts and hooks are in `Context/workspaceContexts.ts`, and `WorkspaceContext.tsx`
  exports only the provider. The search contexts are split the same way: `fdaSearchContexts.ts` and
  `nadacSearchContexts.ts` hold the context, types, and checked reader, and `FdaSearchContext.tsx`
  and `NadacSearchContext.tsx` only the provider.
- **A tab switch must not re-render hidden tabs.** The context is split into narrow hooks:
  `useWorkspaceTabs`/`useWorkspaceTab(id)`, `useWorkspacePanes` (changes on every switch),
  `useMobileDrawer` (every tab tap on a phone), and `useWorkspaceActions` (stable). Code inside a
  tab or drawer row must not read the panes or the drawer state; don't bring back one catch-all
  value. `workspaceReducer` keeps the identity of every tab it doesn't change, `TabInstance` and
  `DrawerTab` are `memo`'d on that, and `TabInstance` memoizes its page element.
- Hidden panes use `content-visibility: hidden`, all in one grid cell, so showing a tab reuses its
  layout and its charts see no resize. Split layouts would need their own grid.
- **A search tab's title follows its search until the user names the tab.** It's renamed after
  each search while it has the default title or the one the previous search gave it, and Clear
  search gives it back its default title. A name the user chose is never replaced. Reading the tab
  list re-renders a page on every tab change, so only the search panels
  (`useRenameAfterSearch`, `useRestoreTitleAfterClear`) and `NadacTitleCorrection`
  (`useRetitleSearch`), which renders nothing, read it. The pages themselves never do, and
  `NadacResults` and `FdaResults` are `memo`'d.

## Standalone Search

- `StandaloneSearchHost` mounts `/search/fda` and `/search/nadac` each on its first visit, then
  keeps it mounted across all routes. It owns the visits, the handoff to NADAC, and the shared
  pins. `/search` returns to the last source (FDA at first). Bare and unknown addresses always
  show Welcome, and the legacy `/fda-search` and `/nadac-search` addresses redirect.
- Source tabs and Add search to workspace are in the standalone search panels only; workspace
  tabs omit them.
- Empty FDA results offer a one-click handoff to standalone NADAC
  (`Context/searchNavigation.ts`). Only that handoff changes NADAC's draft and runs the copied
  terms.
- **One `PinnedItemsProvider` wraps just the two `/search` sources**
  (`Context/StandaloneSearchProviders.tsx`), with one `PinnedSection` below the active source.
  Never lift it around the workspace: workspace `TabProviders` give each tab its own pins.
- **Add search to workspace** is an outlined button, like Clear search, at the right of the More
  filters and Clear filters row once a search has been run, and on narrow panels
  joins Search and Clear search, full width under them. It has no caption beside it (removed 2026-11-27): Help's "Workspace tabs and what
  they save" explains that Search state stays in the browser tab. It copies the applied criteria
  with fixed dates, the FDA detail level, and all shared pins, and a failed save opens no tab.
  Only controls that depend on write availability read `WorkspaceReadOnlyContext`.

## Search behavior

Before adding or changing a search field or filter, use the
[`add-search-field`](../.agents/skills/add-search-field/SKILL.md) skill. The rules here are the
contract the user sees.

- **The user never has to know which fields load and which refine.** Only the text terms wait for
  Search; every other field, Dates and Labeler picks included, applies at once (typed dates after
  a short pause). Search is disabled while the terms are the search on screen, unless it failed,
  so it lighting up is the hint to press it.
- **Clear search** puts every field back to a new tab's, so nothing loads; the pins, the tab, and
  FDA's detail level stay.
- **On a phone, term fields open a full-screen picker** (`SearchPanel/TermPicker.tsx`, below
  `sm` by window width), because Safari's keyboard takes about half the
  screen and leaves a dropdown no room. A narrow workspace pane on a desktop keeps the dropdown.
  The field becomes a button (`TermOpener`); the picker is mounted and its text box focused
  within the tap, or iOS won't open the keyboard. It edits a copy: Labeler's Done applies the
  picks in one change, a drug-name field's tapped suggestion or Done fills its draft (Search
  still runs it), and Cancel, Escape, and browser Back discard it. Opening pushes a history
  entry for the same address, and every close other than Back consumes it.
- **One `SearchPanel` per page** (`library/searchCriteria.ts` holds one criteria object per search
  type). The pages pass it their fields as data and it owns the arrangement, so the two pages can't
  drift apart. Its layout follows the panel's own width (`useWidthTier`), never the window's:
  `desktop` from `md` up and `compact` below, and workspace tabs force `compact`. A new
  arrangement is a new `SearchPanelLayout`, not a prop that changes wording.
- **Search dates** default to the last `DEFAULT_NADAC_SEARCH_MONTHS` of loaded data (ending today
  if `app-init` fails) on both pages, and they're the window for everything on the page: there's
  no separate chart dates control. On a narrow panel the Dates presets fill the row as equal 44px
  buttons (`ChartDatesControl`'s `fill`), as do a pinned chart's on a phone (below `sm`, by window
  width, like the dialogs).
- React Query doesn't refetch on focus or reconnect: every mounted tab would refetch at once.
- **A failed `app-init` isn't asked for again until a reload** (`retryOnMount: false` in
  `useAppInit`), so searches run with dates counted back from today and the server's rules alone.
  A search loads only once app-init settles, so a query that went back to pending each time a
  component mounted would take the results away and abort their request, without end.
- **A search's toasts show only while its page is on screen** (`PageVisibleContext`): a workspace
  tab while shown on the workspace route, a standalone page while visible. Errors come back each
  time the page is shown. A result toast ("N products found") shows once per Search, waiting if it
  arrived while hidden, and never for the search a restored tab re-runs on load, for a change of
  dates (even one that recovers a failed or refused search), or for a failed search run again after
  its result was announced. It goes by the search's `lastAction` (`library/searchAction.ts`): each
  Search and handoff is a new action, even for the same terms, and a repeated handoff whose search
  failed runs it again. Clear search takes the toast down and cancels one still waiting, and a
  handoff replaces one still waiting. App-wide toasts are failed storage writes, another window's
  changes, and Pin.
- **A search refused as too large (422) has a notice, not a toast** (`TooManyRowsNotice`). Keep it
  mounted with a null message before the refusal: its status region is what announces it.

### What stays in memory

Saved state and its keys are in the
[`persisted-state`](../.agents/skills/persisted-state/SKILL.md#where-each-kind-of-state-lives)
skill. Everything else lives only as long as its owner:

| Owner | What stays in memory |
| --- | --- |
| Panel | Unapplied text, until the panel unmounts (a custom layout can do that on a switch) or the draft is reset |
| Results | Unpinned chart definitions (`useAddedCharts`), until they reset or the results unmount |
| Search provider | The selection, which a Search, Clear search, or a change of FDA detail level clears, and the last action |
| Page | The refined view, derived from the response and the applied criteria (`use…SearchPage`); which action was announced; a handoff's terms, until the panel takes them or a later Search or Clear search drops them |
| Query client | Responses, which can outlive the components that asked for them. A reload starts a new client |

- **`requested`, `load`, and the response are three things.** `requested` is what the criteria ask
  for, and its dates clip the result. `load` is the request the query fetches: `requested`, or a
  wider one that holds it, set before any response arrives. `data` and `result` name responses.
- **`useFdaSearchQuery` and `useNadacSearchQuery` read the response for `load`.** Only the page
  hooks call them. Two pages with the same load share one request. Build a search's query key
  only with `searchQueryKey`: `useSearchLoad` looks up a refused load (422) by the same key.
- **A response is fresh for ten minutes** after it arrives (`SEARCH_STALE_TIME`). Once nothing
  reads it, React Query's default `gcTime` removes it after five, so switching searches and coming
  back six minutes later can fetch again. A hidden page that's still mounted keeps reading its own.
- Query keys hold search terms. Keep keys and responses in memory, and terms out of URLs and logs.

## Charts and results

- **Never put two pricing units on one axis** (`UnitSplit`) **or in one figure.** A few products
  have packages priced in different units; the FDA product table shows them as "Mixed units"
  (`summarizeByUnit`).
- **Price axes may exaggerate a change at most `MAX_AXIS_EXAGGERATION` times**
  (`fittedPriceAxis`); don't fit tighter.
- **Pinned items are snapshots**, and a change to one redraws only its card. See
  [CHARTS.md](CHARTS.md#explorer-items-system-vs-pinned).
- Result tables build their rows in `library/resultRows.ts` from the same unit summaries as their
  charts, keep Latest Price visible on phones, and save only column visibility overrides. See
  [RESULTS.md](RESULTS.md) before changing a table, price activity, or a chart action.

## UI conventions

- **Multi-line JSX goes in parentheses, starting on its own line** (`return (`, `=> (`, `= (`),
  with the closing `)` under the line that opened it. ESLint enforces it
  (`@stylistic/jsx-wrap-multilines`), but `--fix` adds the parentheses without reindenting, so
  indent the block yourself.
- **Same behavior on every screen.** Layout adapts to the width tier; interaction doesn't. A
  phone-only or desktop-only interaction needs a stated reason in its plan.
- **Accessibility: UI targets WCAG 2.2 Level AA.** Before adding or changing a control, a dialog or
  menu, focus handling, a status message, or a touch target, use the
  [`accessibility`](../.agents/skills/accessibility/SKILL.md) skill. Two touch rules are easy to
  break in a small edit: don't focus a text field from code unless `fromKeyboard(event)` or the
  user asked to type (it opens the phone keyboard), and targets are 44px on narrow layouts (24px
  elsewhere).
- **Theme: every color is written only in `src/theme.ts`**, and components use palette roles.
  Before adding a color, a role, or a chart series color, or retheming, use the
  [`theme`](../.agents/skills/theme/SKILL.md) skill.
- **Global modal** (`openModal`, `openHelp`) is an MUI `Dialog` that owns the width, height, and
  padding (600px, full screen below `sm` or at a viewport height of 500px or less, title and close button in `TitleBar`). Its contents
  bring no `Container`, outer padding, or page heading (`About` and `OnBoarding` take
  `showHeading={false}`). Settings apply at once, so it has no Save button. Openers read only
  `useGlobalModalActions` (stable); `GlobalModal` alone reads the open modal, so Help buttons in
  every tab don't re-render. The phone drawer closes before a modal opens and passes `returnFocus`
  (its toggle). Browser Back closes a modal, and a modal that navigates closes itself. The price change chart dialog is a local
  `Dialog` because Pin inside it needs the tab's pin provider, which the root-level modal is
  outside.
- **Help** is a catalog (`library/help.ts`) and one Markdown article per topic in
  `src/content/help/`, shown in the modal and at `/help/:topic`. Topic IDs are URLs: never rename
  one. `openHelp(topic, { section })` links to a `##` heading (`helpSectionId(heading)`), so
  renaming that heading breaks the link.
- **Settings** (`library/settings.ts`, `SettingsContext`) hold app-wide preferences most people
  never change, plus per-table column visibility overrides. New preferences go here, not in the
  search panel.

## Persistence

The workspace and each search tab's state (search criteria, detail level, and pinned items) go to
`localStorage` and are restored on load; a restored tab re-runs its search when first shown.
Selection isn't saved. Before adding or changing anything saved
to `localStorage` or `sessionStorage`, use the
[`persisted-state`](../.agents/skills/persisted-state/SKILL.md) skill.

- Every read is validated field by field with its own default, so one bad pin never costs the
  others.
- **Several windows:** when another window writes a value this one didn't, this one becomes
  read-only and asks for a reload, or pruning would delete the other's tabs. The app-wide toast
  can be dismissed; the workspace keeps one "Workspace is read-only" notice with Reload above its
  tabs (`Workspace/ReadOnlyNotice.tsx`), and standalone Search disables Add search to workspace.
- **Anything that resets state when data loads undoes a restore.** Store restorable state so it
  needs no reset.

## Commands and testing

```bash
npm run dev      # Vite; copy .env.example to .env.development (VITE_API_URL)
npm run build    # tsc -b && vite build
npm run lint
npm test         # Vitest, src/**/*.test.ts and *.test.tsx
npm run dev:phone  # HTTPS dev server for a real phone; see docs/phone-testing.md
```

The first phone check is Safari in the Xcode iOS Simulator on `http://localhost:5173`: real iOS
WebKit (taps don't focus buttons, sticky hover, the on-screen keyboard), and `localhost` is a
secure context, so `crypto.randomUUID()` works. It has no VoiceOver.

Tests run with `TZ=America/Chicago`, so local-time date bugs fail.

- **Pure tests** (`*.test.ts`) run in Node, with no DOM.
- **Component tests** (`*.test.tsx`, React Testing Library) start with
  `// @vitest-environment jsdom`. `src/test/searchHarness.tsx` renders search components with the
  real providers, hooks, and API code over a controlled `fetch`: the test answers app-init and each
  search POST, and counts the POSTs by source. `src/test/searchReaders.tsx` has small readers of
  each search's state, for tests that run on both sources without the pages. Use stand-ins for
  grids and charts. jsdom has no
  layout, so check grid sizes, chart rendering, scrolling, and responsive layouts in the browser.
