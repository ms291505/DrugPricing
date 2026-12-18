# Make search dependencies and page ownership explicit

The [updated review](../reviews/2026-12-18-client-structure.md#1-make-a-search-safe-to-compose) puts search composition first. A caller can supply every required prop today and still get rows from one search and status from another. A new caller should be able to find the required providers at the page entry point, get a useful error if one is missing, and follow a single path from the query to the displayed rows.

Plan four PRs to `dev`. Start with both search pages, then extract the route map and make pin placement explicit, clarify request names and cache behavior, and narrow the standalone storage API. Paths below start at `client/src/`.

Keep the parallel FDA and NADAC pages, shared panel and results components, and existing top-level folders. Preserve the UI, network requests, and saved data.

## 1. Make both search pages safe to reuse

### Report a missing provider at the first read

Follow the checked readers in `Context/workspaceContexts.ts` and `Context/pinnedItemsContexts.ts`. Give each search context an `undefined` default. Remove the fallback criteria, empty selection, and no-op actions from the context declaration. Initialize real state and actions inside the provider. Keep the raw context private so consumers use the checked hook.

| Reader | Error when the provider is absent |
| --- | --- |
| `useFdaSearchContext` | `useFdaSearchContext requires FdaSearchContextProvider above the calling component.` |
| `useNadacSearchContext` | `useNadacSearchContext requires NadacSearchContextProvider above the calling component.` |

Check only for the missing context value. A provider can have a null load request, wait for startup data, or hold a restored tab's query until activation. Keep the standalone handoff optional. Document in `Context/searchNavigation.ts` that a missing action hides the offer and a null offer leaves the NADAC draft alone.

### Assemble the query and view once per page

A checked reader cannot tell when two valid providers represent different searches. Give each page one hook, `useFdaSearchPage` or `useNadacSearchPage`, that assembles the inputs below. Keep the current request names until PR 3.

1. Read the checked search context and run the source query with that context's load request and enablement flag. Pass the response and the same search inputs into `useRefinedFdaSearch` or `useRefinedNadacSearch` once. Remove the independent query and context lookups inside refinement. React Query continues to own the response.
2. Return typed groups for the panel and results. Give the panel its criteria, actions, filter options, hidden counts, waiting state, and retry controls. Give results one required object containing the view, load request, status, error, selection, relevant actions, and last search. Include FDA detail level and the response needed for the handoff. Derive the page error toast from the same query.
3. Replace the standalone `view` prop and separate status reads in both panels and results. Follow the data into the detail selector, table selection callbacks, and chart source and origin hooks. Supply the matching criteria and loaded data for chart labels, colors, and provenance. Keep FDA price change lists at package level. A child should never pair passed rows with a fresh lookup of the nearest search.
4. Keep panel drafts, result chart definitions, and provider selection with their existing owners. Preserve stable props for memoized results and keep workspace title subscriptions in the panels. Avoid spreading the entire query result into child props or adding a combined tab context.

### Show the supported component tree

Use `Components/FdaSearch/index.ts` and `Components/NadacSearch/index.ts` as the public entry points. Export the page and document its required ancestors and optional slots. Mark panels and results as internal. In the [client map](../../client/AGENTS.md#map), show both working paths under the app's global providers.

| Host | FDA path | NADAC path |
| --- | --- | --- |
| Standalone, inside `StandalonePinsProvider` | `StandaloneFdaProvider` → `FdaSearch` | `StandaloneNadacProvider` → `NadacSearch` |
| Workspace, inside `TabInstance` | `FdaTabProvider` → `FdaSearch` | `NadacTabProvider` → `NadacSearch` |

Explain which host supplies the search context and pin provider. Show that the page hook runs in a descendant of the search provider. Update these paths when PR 2 introduces wrappers. Include a short troubleshooting note. For an absent results section, check the null load guard and startup state. For a successful query with an empty table, follow the page's response through refinement and hidden counts to the rows.

### Check composition with a React render

Use a focused component test or a temporary browser harness with controlled responses for both sources. The current Node tests cover pure rules and cannot verify provider placement. Record the results in the PR.

| Render or action | Expected result |
| --- | --- |
| Render each reader without its provider, then beneath it. | The first read names the hook and missing provider. A correctly wrapped blank search stays quiet and sends no search request. |
| Delay startup data and restore a tab before its first activation. | Neither state throws. A valid search waits until its prerequisites are met. |
| Mount two instances of the same source with different criteria. Resolve one while the other is pending, then fail and retry the second. Repeat for the other source. | Rows, loading, errors, and retry belong to the right instance. Changing selection or filters in one leaves the other's rows and chart labels intact. |
| Return zero matches, then return matches and filter them all out. | The first shows the source's empty state. The second explains what the filters hid. The FDA handoff appears only where offered and eligible. |
| Switch tabs and return to a page with a draft, selection, and an unpinned chart. | Retained state survives. Unrelated hidden tabs skip the switch render. |

## 2. Show where pages stay mounted and who supplies pins

Keep this PR a refactor. The [backlog](../future-work.md#each-a-small-pr-of-its-own) item “Defer Search and Workspace code until the first visit” measured 61% less initial JavaScript in a trial build. Leave that change for a separate PR. The future lazy-loading points are `AppShell` for Workspace and `StandaloneSearchHost` for the source pages and shared pins. Today mounting Workspace on Welcome can start a restored tab's search before the user visits Workspace. Preserve that behavior here and revisit it when deferring the mount.

### Commit 1. Extract the standalone host

1. Move `Components/Search/` to `Components/StandaloneSearch/`. Keep `StandaloneSearch.tsx` as the wrapper for one source. Extract `StandaloneSearchHost.tsx` from [AppShell](../../client/src/App.tsx) and pass it `source: SearchSource | null`. Render the host unconditionally inside the shell grid. Track visited sources in the host, independently of the remembered source used for redirects. Mount the pin provider only on the first actual source visit.
2. Move the FDA handoff, stable navigation callback, memoized page elements, and shared pin section into the host together. Keep one `KeptPage` per visited source in row one and the shared pins in row two, outside both source providers. Preserve visibility contexts and the hidden row's zero height.

Export the host from `Components/StandaloneSearch/index.ts` and use direct imports between siblings. Keep the first visit to a remembered source as a regression check for `f757d15`.

### Commit 2. Put the destinations together

1. Extract `app/AppRoutes.tsx`. Keep the direct Help branch above the workspace provider. After the first non-Help location, retain that provider and one shell across all routes. Initialize the last source from the current source or storage, remember valid visits in memory, and save them. Resolve `/search` before either source has mounted.
2. Include the retained pages in the same JSX route list as the ordinary pages and redirects. Share the path constants below with the visibility matches. Validate `source` once against `fda` and `nadac`. These entries leave the ordinary content slot empty when the shell shows a retained page.

   ```tsx
   <Route path={WORKSPACE_PATH} element={null} />
   <Route path={SEARCH_SOURCE_PATH} element={source ? null : <Navigate to="/welcome" replace />} />
   ```

   Use `/workspace` and `/search/:source` for those paths. Render the route list on every shell visit. Put the row-one grid wrapper on ordinary page content only so an empty box cannot cover a retained page.
3. Extract `app/AppShell.tsx` and move `KeptPage.tsx` beside it. Pass the shell workspace visibility, the current source, and ordinary route content. Keep the bar, modal, grid, and memoized workspace in the shell. Preserve the scroll reset on Welcome, About, and Help, and per-page scroll restoration in `KeptPage`. Leave pane assignment and first activation in Workspace and `TabInstance`. Keep the stable query client, theme, toaster, and global provider order in `App.tsx`.

Import `./app/AppRoutes` directly from `App.tsx`. Omit `app/index.ts` so `./app` cannot resolve to different modules on case-sensitive and case-insensitive file systems.

### Commit 3. Require each caller to choose a pin section

Make `pinnedSection` a required `ReactElement | null` on both search pages. Remove the default and the pages' imports of `PinnedSection`. Keep the slot in each existing flex container to preserve spacing. Standalone passes null explicitly because the host renders the shared section. A future search dialog can also opt out.

Add `FdaSearchTab` and `NadacSearchTab` in `Components/Workspace/`. Register them as the two search content components in `library/tabTypeRegistry.ts`. Each forwards the compact panel layout from `TabInstance` and supplies `pinnedSection={<PinnedSection />}` inside its existing tab provider. Keep the provider stacks, registry location, tab model, and Collection unchanged.

### Browser checks

| Action | Expected result |
| --- | --- |
| Open a Help topic directly with existing workspace data. Then visit Welcome and return to Help. | The bar and modal work on entry. No workspace mount or pruning occurs until Welcome. The workspace stays mounted on return. |
| Open `/search` with no preference, then with NADAC remembered in a fresh page load. | FDA opens by default. The remembered source mounts on its first visit even when it matches the initial preference. |
| Start at each legacy URL, try `/`, `/search/xyz`, and another unknown path, then use Back. | Legacy URLs resolve to their sources. Unknown and bare paths reach Welcome. Redirects replace history entries. |
| Leave a draft and scroll each source. Switch through Workspace and Help, then return to each source. | Drafts and scroll positions survive. Both sources share one pin section. Hidden pages leave no blank space or visible toasts. |
| Visit NADAC normally, then use the empty FDA results offer twice. | Ordinary navigation preserves the NADAC draft. Each explicit handoff copies and runs the offered terms, including a repeated offer. |
| Pin different charts in FDA and NADAC workspace tabs. Switch tabs, reload, and force a search failure. | Each tab has one independent section with the original spacing. Snapshots survive the failure. Standalone pins stay separate. |
| Switch panes with another tab hidden, then hot-update a search page. | Unrelated hidden tabs skip the switch render. Only visible pages show toasts. Hot updates work without a registry import cycle. |

## 3. Name the search requests and share the cache key

Follow the [search field guide](../../.agents/skills/add-search-field/SKILL.md). Change both sources in one PR so a reader can follow the same names from either context to its query and view.

1. In [useSearchLoad](../../client/src/hooks/useSearchLoad.ts), keep `loadRequest` as the factory and `requested` as its result. Rename `loaded` to `load` for the request selected by `nextLoad`. It can cover a wider window than `requested` and exist before any response arrives. In both contexts change the action alias from `search: load` to `search: runSearch`, then update the context types, defaults, values, and consumers. Keep `lastSearch` separate for notifications.
   In `library/searchCriteria.ts`, use `load` for the request parameters of `loadHolds`, `fdaLoadHolds`, and `nextLoad`, including callback signatures. Use `loadRefused` for the flag and `loadCodes` for the first argument of `labelerCodesHold`. Update comments and keep response names such as `loadedPrices`.
2. Add a pure `searchQueryKey` helper in `library/searchQueryKey.ts`. Return the existing pair of source key and load request, including the disabled query's null case. Use it in both queries and the exact cache lookup for the held request in `useSearchLoad`. Retain the live subscription so a late 422 invalidates the held load. Keep FDA date widening inside the query function, after key construction.
3. Rename the hook files and use named exports `useFdaSearchQuery` and `useNadacSearchQuery`. Rename `getAdvancedFdaSearchReqults` to `getFdaSearchResults` and `STALE_TIME.default` to `SEARCH_STALE_TIME`. Keep the ten-minute freshness setting on both queries. Reserve `data` or `result` for responses. Keep one `useRefined…Search` call per page and pass the view down.

Add a lifetime table to [the client guide](../../client/AGENTS.md). A search response is fresh (`staleTime`) for ten minutes after a successful fetch. Once the last observer leaves, the [default browser garbage collection timer (`gcTime`)](https://tanstack.com/query/v5/docs/framework/react/guides/important-defaults) can remove the idle query after five minutes. Switching searches and returning six minutes later can therefore fetch again. Hiding a mounted page can leave its observer attached. Reload creates a new query client. Keep query keys and responses in memory and search terms out of URLs and logs.

### Checks

- Check `searchCriteria.test.ts` for reuse and refusal cases. Exercise the subscription in the browser because the Node tests cover pure rules.
- Inspect POST counts for both sources. Two mounted pages with the same fresh query key share the response and keep independent selection. Narrowing dates after success reuses the response. FDA labeler picks covered by the load refine locally. Expanding beyond coverage requests data.
- Narrow after a 422 and again while a broad request that will return 422 is pending. In both cases the narrower request must run once. Check the shown dates and rows, and confirm that date changes and restored searches produce no new-search toast.

## 4. Hide standalone storage IDs behind source-specific readers

Use the [storage guide](../../.agents/skills/persisted-state/SKILL.md). Keep [persist.ts](../../client/src/library/persist.ts) as the public entry point.

1. Add `loadStandaloneFdaSearch()` and `loadStandaloneNadacSearch()` using the existing validated tab readers internally. Return null for missing or invalid records. Construct fresh objects containing only `{ criteria, detailLevel }` for FDA and `{ criteria }` for NADAC. A narrower TypeScript annotation alone would still expose legacy pins at runtime.
2. Use the readers as lazy initializers in `Context/StandaloneSearchProviders.tsx`. Make `STANDALONE_TAB_IDS` private. Keep `loadSearchPins` as the sole source of standalone snapshots. Preserve the version, keys, migration, validation, pruning, and write ordering.
3. Extend the client guide's lifetime table and link the storage guide. The panel owns unapplied text. Results own unpinned chart definitions through `useAddedCharts`. Unmounting either drops its local state even while the response is cached. The search provider owns selection. The page derives the view from the query and applied criteria. Reload loses drafts, selection, and unpinned charts. Session storage holds applied standalone criteria, FDA detail level, and shared pins. Local storage holds the source preference, settings, and workspace. Restored criteria can repeat a search. Pins contain their own prices and can render when a search fails.

### Checks

- In `persist.test.ts`, use literal legacy IDs in fixtures. Assert exact reader results for both sources, including records with old pins and missing records. For cleanup, empty shared pins, and failed shared writes, inspect `data.pinnedItems` in the raw session storage envelopes. This verifies that migration clears old pins only after a successful save.
- Reload once after applying both searches, changing FDA detail level, pinning a chart, and leaving an unapplied edit. Both sources restore their applied criteria, FDA restores its detail level, and the shared pin appears once. The draft edit disappears.

## Completion checks for each PR

Run `npm test`, `npm run lint`, and `npm run build` in `client/`. Use the [worktree server guide](../../.agents/skills/worktree-servers/SKILL.md) before starting servers from a worktree. Update the client map, relevant chart and results guides, and affected skill references in the same PR as each move.

Start at either search folder. A contributor should be able to name the required providers, trace the displayed rows and status to one query, and predict what happens when a dependency is omitted. Then check that they can find a destination in `AppRoutes`, trace a saved field from `persist.ts`, and explain from the pin provider and snapshot reader why a pin survives a failed search.
