# Make search dependencies and page ownership explicit

The [updated review](../reviews/2026-12-18-client-structure.md#1-make-a-search-safe-to-compose) puts search composition first. A caller can supply every required prop today and still get rows from one search and status from another. A new caller should be able to find the required providers at the page entry point, get a useful error if one is missing, and follow a single path from the query to the displayed rows.

**Target `client-structure` for every implementation PR in this plan.** Branch from the latest `client-structure` for PRs 1, 2, 3a, 3b, and 4. Once all five have merged and the combined changes pass the completion checks, open one PR from `client-structure` into `dev`. Deferred PR 5 does not block that merge.

Catch missing providers first. Settle the request names before building a public interface around them. Consolidate search dependencies in the existing layouts first. Then support custom layouts, extract the standalone host and routes, and leave the storage cleanup for later. Paths below start at `client/src/`.

Preserve the UI, network requests, and saved data. Defer explicit pin placement until [Workspace redo](../future-work.md#workspace-redo-2026-11-01) determines whether search tabs remain. New tab wrappers would be short-lived if collections replace search tabs. Keep the registry in place and avoid importing workspace components through the workspace index from the registry.

## 1. Report missing search providers and document the component tree

### Report a missing provider at the first read

Follow the checked readers in `Context/workspaceContexts.ts` and `Context/pinnedItemsContexts.ts`. Give each search context an `undefined` default. Remove the fallback criteria, empty selection, and no-op actions from the context declaration. Initialize real state and actions inside the provider. Split each module so the existing `FdaSearchContext.tsx` and `NadacSearchContext.tsx` export only provider components. Put the context, types, and checked reader in `Context/fdaSearchContexts.ts` and `Context/nadacSearchContexts.ts`. Export each context for its provider to import. Switch consumers to the checked readers. Keep imports one-way so Fast Refresh can update the providers.

| Reader | Error when the provider is absent |
| --- | --- |
| `useFdaSearchContext` | `useFdaSearchContext requires FdaSearchContextProvider above the calling component.` |
| `useNadacSearchContext` | `useNadacSearchContext requires NadacSearchContextProvider above the calling component.` |

Check only for the missing context value. A provider can have a null load request, wait for startup data, or hold a restored tab's query until activation. Keep the standalone handoff optional. Document in `Context/searchNavigation.ts` that a missing action hides the offer and a null offer leaves the NADAC draft alone.

Remove the unused `FdaSearchContextProvider` from `BlankTabProvider` in `Context/TabProviders.tsx`. Keep its pin provider. A new tab should have no search context until the user chooses a source. Check that both choices still open a working search.

### Document the existing entry points

In the two search folders' `index.ts` files and the [client map](../../client/AGENTS.md#map), show the supported paths under the app's global providers. Name the search and pin providers each host supplies. Explain that a hook reads ancestors of its calling component, so provider setup and the component calling search hooks must be separate.

| Host | FDA path | NADAC path |
| --- | --- | --- |
| Standalone, inside `StandalonePinsProvider` | `StandaloneFdaProvider` → `FdaSearch` | `StandaloneNadacProvider` → `NadacSearch` |
| Workspace, inside `TabInstance` | `FdaTabProvider` → `FdaSearch` | `NadacTabProvider` → `NadacSearch` |

Document the current pin default. Standalone passes `pinnedSection={null}` and places one shared section below the sources. Workspace pages omit the prop and render their own section. Pin actions still require a pin provider when the section is hidden.

### Commit component tests

Add `jsdom` and React Testing Library as client dev dependencies and update the lockfile. Use Vitest's per-file `// @vitest-environment jsdom` in the new `.test.tsx` files. Keep pure tests in Node and preserve `TZ=America/Chicago`. Update the testing section in `client/AGENTS.md`. Build one small render helper with the required providers, a fresh query client per test, and controlled startup and search responses. Use the production `shouldRetry` from `library/apiErrors.ts` and the same focus and reconnect settings as `App.tsx`. Reject with a real `ApiError` for 422 so the production policy skips retries. Share the client between providers in the same test. Allow tests to resolve or reject requests independently and count search POSTs by source and request. Clean up renders and the client after each test.

Exercise real providers, query subscriptions, and state transitions. Use lightweight stand-ins at the grid and chart boundaries to inspect inputs and invoke callbacks. Leave actual chart rendering, grid dimensions, scrolling, and responsive layouts to the browser.

- For each source, render a small reader without its provider and assert the named error. Repeat inside `BlankTabProvider` to guard against accidental defaults.
- Render a blank search under its provider. Expect no error and no search POST. Check delayed startup and an inactive restored tab separately. A valid search waits for startup and activation.
- Mount two providers of the same source side by side with different criteria. Drive their readers independently and verify that changes to criteria and selection stay with the intended provider. Repeat for both sources. Extend these tests through the UI in PR 3a.

## 2. Name the search requests and share the cache key

Follow the [search field guide](../../.agents/skills/add-search-field/SKILL.md). Change both sources in one PR so a reader can follow the same names from either context to its query and view.

1. In [useSearchLoad](../../client/src/hooks/useSearchLoad.ts), keep `loadRequest` as the factory and `requested` as its result. Rename `loaded` to `load` for the request selected by `nextLoad`. It can cover a wider window than `requested` and exist before any response arrives. In both contexts change the action alias from `search: load` to `search: runSearch`, then update the context types, values, and consumers. Keep `lastSearch` separate for notifications.
   In `library/searchCriteria.ts`, use `load` for the request parameters of `loadHolds`, `fdaLoadHolds`, and `nextLoad`, including callback signatures. Use `loadRefused` for the flag and `loadCodes` for the first argument of `labelerCodesHold`. Update comments and keep response names such as `loadedPrices`.
2. Add a pure `searchQueryKey` helper in `library/searchQueryKey.ts`. Return the existing pair of source key and load request, including the disabled query's null case. Use it in both queries and the exact cache lookup for the held request in `useSearchLoad`. Retain the live subscription so a late 422 invalidates the held load. Keep FDA date widening inside the query function, after key construction.
3. Rename the hook files and use named exports `useFdaSearchQuery` and `useNadacSearchQuery`. Rename `getAdvancedFdaSearchReqults` to `getFdaSearchResults` and `STALE_TIME.default` to `SEARCH_STALE_TIME`. Keep the ten-minute freshness setting on both queries. Reserve `data` or `result` for responses. Keep one `useRefined…Search` call per page and pass the view down.

Document in-memory lifetimes in [the client guide](../../client/AGENTS.md). Link to the [storage guide](../../.agents/skills/persisted-state/SKILL.md#where-each-kind-of-state-lives) for saved state and keys.

| Owner | What stays in memory |
| --- | --- |
| Panel | Unapplied text lasts until the panel unmounts or the draft is reset. |
| Results | `useAddedCharts` holds unpinned chart definitions until reset or unmount. |
| Search provider | Selection lives with the provider and follows the existing search and detail-level resets. |
| Page | The refined view is derived from the response and applied criteria. |
| Query client | Cached responses can outlive the components that requested them. Reload creates a new client. |

A search response is fresh (`staleTime`) for ten minutes after a successful fetch. Once the last observer leaves, the [default browser garbage collection timer (`gcTime`)](https://tanstack.com/query/v5/docs/framework/react/guides/important-defaults) can remove the idle query after five minutes. Switching searches and returning six minutes later can therefore fetch again. Hiding a mounted page can leave its observer attached. Keep query keys and responses in memory and search terms out of URLs and logs.

### Commit query regression tests

Use the PR 1 helper with both sources. Keep the pure reuse and refusal cases in `searchCriteria.test.ts`. Exercise the real cache subscription here and assert search POST counts separately from startup requests.

| Scenario | Expected requests and state |
| --- | --- |
| Start a broad search, narrow the dates while it is pending, then reject the original request with a 422. | One broad POST and no narrow POST before rejection. The refusal alone triggers exactly one narrow POST without another edit. Resolve it and verify the narrower rows and dates replace the refusal. |
| Resolve a broad search successfully, then narrow within its dates. | One POST total. The displayed window and rows narrow using the cached response. |
| Mount two active providers with the same request and select a row in one. | One shared POST. Only the first provider's selection changes. |
| Restore a valid search in an inactive tab with startup data ready. Activate it, then hide and show it again while fresh. | Zero POSTs before activation, one on activation, and no additional POST on return. |

In the browser, narrow both before and after a refusal. Verify recovery, displayed dates, and row counts. Check that covered FDA labeler picks refine locally and expanding beyond coverage fetches. Restores and date changes should stay quiet.

## 3a. Consolidate search dependencies in the existing layouts

Checked readers catch missing providers. They cannot detect two valid providers supplying different searches. Introduce internal `useFdaSearchPage` and `useNadacSearchPage` hooks so each page supplies matching data and actions. Keep both pages stacked, with their current exports and component lifetimes. This PR can ship independently of the custom layout API.

### Capture the performance baseline before changing the pages

Measure the existing stacked pages before starting PR 3a. Repeat after PR 3a and PR 3b using the same large result set and build settings. Record which targets the baseline already meets, especially when switching FDA detail levels. Flag any pre-existing misses separately and allow no regression from baseline. Record React Profiler commits and temporary counters around the expensive calculations. Start counting after the initial load settles, repeat each action in isolation, and report the deltas in the PR. Count actual calculations separately from hook calls. Remove temporary instrumentation before merging.

| Action | Acceptance criterion |
| --- | --- |
| Type an unapplied term. | Zero results renders. |
| Select a row. | Zero additional refinements or price change scans. |
| Add a chart for the current selection. | Zero table renders caused by adding the chart. |
| Rename another workspace tab. | Zero results renders in the unaffected tab. |
| Switch FDA detail levels. | Reuse unchanged package data and package scans. Only calculations that depend on detail level rerun. |

Check actual grid sizing, chart rendering, and responsive layouts on desktop and narrow screens. Check that **Add search to workspace** stays hidden when idle, stays disabled until success, and copies the requested dates even when the load covers a wider window. Check that FDA's intro follows the applied criteria and that hidden tabs stay quiet.

### Keep every search-dependent input together

1. Read the checked search context and run the source query with `load` and `searchEnabled` from that context. Pass the response and the same search inputs into `useRefinedFdaSearch` or `useRefinedNadacSearch` once. Remove the independent query and context lookups inside refinement. React Query continues to own the response.
2. Return typed groups for the panel and results. Give the panel its criteria, actions, filter options, hidden counts, waiting state, and retry controls. Give results one required object containing the view, load request, status, error, selection, relevant actions, and last search. Include FDA detail level and the response needed for the handoff. Keep the existing toast and notice locations in this PR.
3. Replace the standalone `view` prop and separate status reads in both panels and results. Pass criteria to `FdaSearchIntro`. Follow the data into the detail selector, table selection callbacks, and chart source and origin hooks. Supply the matching criteria and loaded data for chart labels, colors, and provenance. Keep FDA price change lists at package level. A child should never pair passed rows with a fresh lookup of the nearest search.
4. Keep panel drafts, result chart definitions, and provider selection with their existing owners. Preserve stable props for memoized results and leave title subscriptions in the panels until PR 3b. Avoid spreading the entire query result into child props or adding a combined tab context.
5. Replace the finished `standaloneAction` element at the page boundary with an optional typed component slot. The standalone host supplies `AddFdaSearchToWorkspace` or `AddNadacSearchToWorkspace`. The page renders it with applied criteria, requested dates, FDA detail level where applicable, and status derived from `load` and query success. Include the rendered action in the panel object alongside the layout and navigation slots. Remove both independent query and search context reads from `Components/Search/AddSearchToWorkspace.tsx`. Keep pin, visibility, and write availability subscriptions in the action.

Add a troubleshooting note to the client map. When the results section is absent, check the `load === null` guard and startup state. When a successful query yields an empty table, trace the page's response through refinement and hidden counts to the rows.

### Commit tests for data ownership

| Render or action | Expected result |
| --- | --- |
| In a test fixture, put a second valid provider between the page hook and the results with a different search. | Rows, status, selection actions, and chart provenance still follow the hook that supplied the results. |
| Mount two instances of the same source with different criteria. Resolve one while the other is pending, then fail and retry the second. Repeat for the other source. | Rows, loading, errors, and retry belong to the right instance. Changing selection or filters in one leaves the other's rows and chart inputs intact. |
| Return zero matches, then return matches and filter them all out. | The first shows the source's empty state. The second explains what the filters hid. The FDA handoff appears only where offered and eligible. |
| Switch tabs and return to a page with a draft, selection, and an unpinned chart. | Retained state survives. Unrelated hidden tabs skip the switch render. |

## 3b. Support custom layouts without losing page behavior

**Behavior that must survive a layout change belongs to the page or provider.** Keep the search provider and page mounted while switching between the panel and results. Implement the lifetime changes first on the stacked pages, then expose the layout option in a separate commit. Update the client guide's lifetime table and examples alongside the changes.

### Commit 1. Keep notifications, handoffs, and title correction mounted

- **Search action identity.** Give each accepted user search and each valid new handoff a fresh in-memory ID scoped to its search provider. Assign it once when the action is accepted, including while awaiting startup. Associate it with the applied request so a previous response cannot announce a pending search. Keep the ID out of query keys, storage, and the existing chart reset keys. Restores, date changes, filters, and automatic retries create no new action.
- **Success notifications.** Move result counts and `useNewSearchResult` to the page. Replace serialized request identity with the action ID. Keep `SearchResultToast` mounted and announce the current action's success once, even on a cache hit. A hidden page waits until shown. A temporary loss of success during a date change must leave the announced ID intact.
- **Clear search.** Dismiss the outstanding result toast immediately, cancel any pending announcement, and reset notification history on explicit clear. A late response for the cleared search must stay silent. Searching the same terms again gets a new ID.
- **FDA handoff.** Move offer consumption from `NadacSearchPanel` to `useNadacSearchPage`. Remember the offer by object identity, apply the existing validation, and run a valid offer once even if the panel is absent. Deliver the description and cleared NDC as a one-time draft update to the mounted or next panel. Acknowledge delivery so a later remount cannot replay it. Discard a pending draft update if a subsequent search or clear supersedes it. A new offer with identical text remains a new action. Keep ordinary edits local to the panel.
- **NADAC titles.** Move the startup rules transition and `useRetitleSearch` out of `NadacSearchPanel` into a small, continuously mounted child of the NADAC page. Pass applied criteria from the page. Keep the workspace subscription local to that child so title updates cannot rerender results. Correct an automatic title once when rules arrive, preserving user names and cleared tabs. Keep the ordinary Search and Clear title handlers in the panel. Update the title subscription rule in `client/AGENTS.md`.

### Commit 2. Offer a layout callback on each page

A public hook would let callers omit feedback, mount it twice, or pass a visibility flag inconsistent with the layout. Prefer an optional `renderLayout` prop on the existing page. The page calls its internal hook once and owns feedback outside the callback. The callback receives the same typed panel and results objects used by the default layout. No visibility flag is needed.

Keep the default page export and add only the matching panel and results as named exports per feature. Infer callback inputs from the page where practical. Keep page hooks, query and refinement hooks, and intermediate types internal. Use direct sibling imports and parallel source implementations. Document both layouts beside the exports and in the client map.

Without the callback, preserve the stacked layout, FDA intro, and existing inline results notice. With the callback, let the host arrange either or both components. Keep the pin slot outside the callback and preserve its default. This FDA example assumes the required search and pin providers and a host that places pins separately.

```tsx
<FdaSearch
  pinnedSection={null}
  renderLayout={({ panel, results }) => (
    showResults
      ? <FdaResults results={results} />
      : <FdaSearchPanel panel={panel} />
  )}
/>
```

Switching this way drops the unmounted panel's draft or the results' unpinned charts. Hosts that need those values across switches can keep both mounted and hide the inactive one. Include working examples for both sources in the tests. Leave the workspace modal design open.

### Keep a refusal visible and announce it once

Follow the [accessibility guide](../../.agents/skills/accessibility/SKILL.md). Keep ordinary errors in the page's `QueryErrorToast`. For a 422, suppress the toast and show exactly one `TooManyRowsNotice`. Keep its current location in stacked results. In custom layouts, place it in a stable page slot just above the callback output and suppress the duplicate in results. Switching views must leave the same notice mounted. Clear it on recovery or clear.

Use one announcement source for the refusal. Keep a status region mounted and empty before the refusal arrives. Avoid a second announcement from the MUI Alert's implicit alert role. With VoiceOver on macOS in Safari or Chrome, trigger a refusal, switch views via keyboard, and recover. Confirm the refusal is read once, focus stays on the expected control, and recovery leaves no stale notice. Check both stacked and custom layouts.

### Commit lifecycle tests with the corresponding changes

| Render or action | Expected result |
| --- | --- |
| Switch from panel to results and back using only public exports. | The applied search and matching response stay available across switches. Both layouts report query errors. |
| Submit from the panel and resolve before results mount. Repeat with a switch while pending and with the page hidden. | Exactly one success notification per user search, delayed while the page is hidden. Remounting results never duplicates it. Restore and date changes produce none. |
| Search successfully, clear while the toast is visible, then repeat identical criteria against a fresh cache entry. | Clear dismisses the toast. The second action announces exactly once with no second search POST. Clearing a pending or hidden search prevents any later announcement. |
| Change dates after a success, temporarily lose success, then recover. | The original action stays announced. No additional success toast appears. |
| Deliver two distinct valid FDA offers with identical text while NADAC is visible, allowing each to succeed. | Each action announces once even if the second reuses the cache. Rerendering the same offer produces no action. |
| Submit a short description and valid NDC before rules arrive. Unmount the panel, resolve rules, then search again. | The automatic title changes to the NDC while the panel is absent and follows the next search. Repeat with a manual rename and with a clear. Neither is overwritten. |
| Reject with a 422 in panel-only mode. Switch to results and back, then recover. | One visible inline explanation in each layout, no duplicate toast, and no stale notice after recovery. Also cover the stacked page. |
| Consume an offer, run a different NADAC search, then remount the panel. Send another offer with the original text. | Remounting preserves the later search without replay. The new offer applies once. Also deliver an offer with the panel absent and check the next draft and search action count. |
## 4. Extract the standalone host and show where pages stay mounted

Keep this PR a refactor. The [backlog](../future-work.md#each-a-small-pr-of-its-own) item “Defer Search and Workspace code until the first visit” measured 61% less initial JavaScript in a trial build. Leave that change for a separate PR. The future lazy-loading points are `AppShell` for Workspace and `StandaloneSearchHost` for the source pages and shared pins. Today mounting Workspace on Welcome can start a restored tab's search before the user visits Workspace. Preserve that behavior here and revisit it when deferring the mount.

### Commit 1. Extract the standalone host

1. Move `Components/Search/` to `Components/StandaloneSearch/`. Keep `StandaloneSearch.tsx` as the wrapper for one source. Extract `StandaloneSearchHost.tsx` from [AppShell](../../client/src/App.tsx) and pass it `source: SearchSource | null`. Render the host unconditionally inside the shell grid. Track visited sources in the host, independently of the remembered source used for redirects. Mount the pin provider only on the first actual source visit.
2. Move the FDA handoff, stable navigation callback, memoized page elements, and shared pin section into the host together. Keep one `KeptPage` per visited source in row one and the shared pins in row two, outside both source providers. Preserve visibility contexts and the hidden row's zero height.

Export the host from `Components/StandaloneSearch/index.ts` and use direct imports between siblings. Keep the first visit to a remembered source as a regression check for `f757d15`.

### Commit 2. Put the destinations together

1. Extract `shell/AppRoutes.tsx`. Keep the direct Help branch above the workspace provider. After the first non-Help location, retain that provider and one shell across all routes. Initialize the last source from the current source or storage, remember valid visits in memory, and save them. Resolve `/search` before either source has mounted.
2. Include the retained pages in the same JSX route list as the ordinary pages and redirects. Share the path constants below with the visibility matches. Validate `source` once against `fda` and `nadac`. These entries leave the ordinary content slot empty when the shell shows a retained page.

   ```tsx
   <Route path={WORKSPACE_PATH} element={null} />
   <Route path={SEARCH_SOURCE_PATH} element={source ? null : <Navigate to="/welcome" replace />} />
   ```

   Use `/workspace` and `/search/:source` for those paths. Render the route list on every shell visit. Put the row-one grid wrapper on ordinary page content only so an empty box cannot cover a retained page.
3. Extract `shell/AppShell.tsx` and move `KeptPage.tsx` beside it. Pass the shell workspace visibility, the current source, and ordinary route content. Keep the bar, modal, grid, and memoized workspace in the shell. Preserve the scroll reset on Welcome, About, and Help, and per-page scroll restoration in `KeptPage`. Leave pane assignment and first activation in Workspace and `TabInstance`. Keep the stable query client, theme, toaster, and global provider order in `App.tsx`.

Update the client map and component tests for the new paths. Preserve the current standalone and workspace pin placement.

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

## 5. Deferred cleanup of standalone storage readers

All preceding PRs can ship without this cleanup. Standalone page providers only need criteria and FDA detail level. The migration still needs the legacy pins. Pick this up when narrowing the storage API is useful.

Use the [storage guide](../../.agents/skills/persisted-state/SKILL.md). Keep [persist.ts](../../client/src/library/persist.ts) as the public entry point.

1. Add `loadStandaloneFdaSearch()` and `loadStandaloneNadacSearch()` using the existing validated tab readers internally. Return null for missing or invalid records. Construct fresh objects containing only `{ criteria, detailLevel }` for FDA and `{ criteria }` for NADAC. A narrower TypeScript annotation alone would still expose legacy pins at runtime.
2. Use the readers as lazy initializers in `Context/StandaloneSearchProviders.tsx`. Make `STANDALONE_TAB_IDS` private. Keep `loadSearchPins` as the sole source of standalone snapshots. Preserve the version, keys, migration, validation, pruning, and write ordering.

### Checks

- In `persist.test.ts`, use literal legacy IDs in fixtures. Assert exact reader results for both sources, including records with old pins and missing records. For cleanup, empty shared pins, and failed shared writes, inspect `data.pinnedItems` in the raw session storage envelopes. This verifies that migration clears old pins only after a successful save.
- Reload once after applying both searches, changing FDA detail level, pinning a chart, and leaving an unapplied edit. Both sources restore their applied criteria, FDA restores its detail level, and the shared pin appears once. The draft edit disappears.

## Completion checks for each PR

Run `npm test`, `npm run lint`, and `npm run build` in `client/`. Use the [worktree server guide](../../.agents/skills/worktree-servers/SKILL.md) before starting servers from a worktree. Update the client map, relevant chart and results guides, and affected skill references in the same PR as each move.

Start at either search folder. A contributor should be able to name the required providers, trace the displayed rows and status to one query, and predict what happens when a dependency is omitted. Then check that they can find a destination in `AppRoutes`, trace a saved field from `persist.ts`, and explain from the pin provider and snapshot reader why a pin survives a failed search.
