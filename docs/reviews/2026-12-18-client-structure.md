# Finding your way through the client

Static review of `dev` at `9fcd423`, December 18, 2026. Paths below start at `client/src/` unless linked. The review covers how developers and agents find code, trace ownership, and predict where a change belongs. A follow-up reading of `workspace-redo` at `00cf22c` informed the assessment of component reuse. The recommendations apply to the shared client on `dev` and leave open the outcome of [Workspace redo](../future-work.md#workspace-redo-2026-11-01).

**Make required dependencies visible and make missing ones fail at the point of use.** I originally put route organization first. The reuse exercise exposed a more basic problem. A developer can find the right results component, supply every required prop, and still get an empty table because the rows and query status come from different searches. Moving the files would leave that problem intact.

Keep the parallel FDA and NADAC page structure. Extend that consistency to how both pages obtain their data, report missing dependencies, and describe the state they own.

## What a reader can predict today

| Task | Where I would start | What I found |
| --- | --- | --- |
| Change the FDA results layout | [FdaResults](../../client/src/Components/FdaSearch/FdaResults.tsx) | Direct hit. The matching NADAC file exists. Both pages assemble a panel, results, and pins, with shared frames in SearchPanel and ResultsSection. |
| Find the page at `/search/fda` | [App](../../client/src/App.tsx), then a Route element | There is no such element. A match, a visited set, a memoized element, and a wrapper in `Components/Search/` lead to the page. |
| Find what goes inside a workspace tab | [TabInstance](../../client/src/Components/Workspace/TabInstance.tsx) | One lookup gives both provider and content. The surprising part is finding that UI wiring in [library/tabTypeRegistry.ts](../../client/src/library/tabTypeRegistry.ts). |
| Change the preset buttons in the search form | [DatesField](../../client/src/Components/SearchPanel/DatesField.tsx) | The shared control lives under ExplorerGrid and has “Chart” in its name. |
| Find the saved FDA results | [persist.ts](../../client/src/library/persist.ts) | The tab stores instructions to repeat the search. A pin can separately contain historical prices. The distinction only becomes clear after following both readers. |

The [client guide](../../client/AGENTS.md) is useful once a reader knows which concept to look up. The convention worth extending is that a feature has a recognizable entry file, smaller components named for their job, and pure rules with adjacent tests. The biggest gaps occur where two features meet.

## 1. Make a search safe to compose

### What the component signature leaves out

[FdaResults](../../client/src/Components/FdaSearch/FdaResults.tsx) and [NadacResults](../../client/src/Components/NadacSearch/NadacResults.tsx) each require one prop, `view`. Its type guarantees a usable object. The reader still has to infer that three inputs must describe the same search.

| Input | What the component takes from it | What a caller can see |
| --- | --- | --- |
| `view` prop | Refined rows, shown dates, and hidden counts | The shape is explicit. The search that produced it is unknown. |
| Query hook | Loading, success, errors, and for FDA the response used by the handoff notice | The component reads the query for the nearest search provider. |
| Search context | Criteria, load request, selection, and actions | This also decides whether the entire results section renders. |

In the reuse exercise, the component computing the view read context from above itself. Its children read a provider it rendered beneath itself. With no provider above, the parent received default criteria and a null load request. That disabled its query, and the refinement hook supplied an empty collection. The children could still run a real query. Static inspection establishes that the two reads diverge. It cannot confirm whether a network request completed.

This gives a maintainer two distinct places to look. If the entire section is absent, check the results component's `loaded === null` guard. If the section is present and the query succeeded, trace the rows back to the page that built `view`. Checking the response alone cannot explain what the table received.

### Adopt a convention the client already uses

[Workspace readers](../../client/src/Context/workspaceContexts.ts) and [pin readers](../../client/src/Context/pinnedItemsContexts.ts) already report missing required providers. [Global modal state](../../client/src/Context/globalModalContexts.ts) reserves `undefined` for a missing provider and uses `null` for a closed modal. That distinction is especially useful here.

- **Required dependency.** Give [FDA](../../client/src/Context/FdaSearchContext.tsx) and [NADAC](../../client/src/Context/NadacSearchContext.tsx) the same checked reader convention. Reserve a distinct value for an absent provider. Have the reader name the hook and expected provider in its error. Keep real initial criteria and actions inside the provider. A no-op search action conceals an assembly mistake.
- **Valid idle state.** A mounted search can have no applied terms, be waiting for startup data, or be held until its tab is shown. Keep those states valid. A successful search can also have zero matches or have every row filtered out.
- **Optional feature.** Keep absence meaningful where the host chooses whether to offer something. The [standalone handoff](../../client/src/Context/searchNavigation.ts) is a good example. Document what omission means next to the declaration.

### Give one owner responsibility for matching rows to status

A checked reader catches a missing provider. It cannot detect two valid providers supplying different searches. I would keep the existing source page as the place that assembles the data. Have one page-level hook per source combine the query state, the refined view derived from that query, and the criteria and actions the results need. Pass the relevant parts together to the panel and results. Remove independent reads of the same status and rows from those children as they adopt that interface. Trace dependent chart hooks too, so moving a read one level down does not hide the same dependency.

Keep React Query responsible for the response and compute the refined view once. Keep subscriptions narrow for hidden tabs. The goal is a single place to verify that the inputs agree. It requires neither copying query data into context nor combining every tab concern into one provider.

Make each search folder's entry file the example of supported composition. In the [client map](../../client/AGENTS.md#map), point to the page, the provider it requires, and the two hosts that supply it. Mark which child components are internal. A developer or agent should be able to start from the folder and discover the minimum working tree without tracing back through App and the tab registry.

## 2. Make the route map and page lifetimes readable together

[main.tsx](../../client/src/main.tsx) is already a clear entry point. In [App.tsx](../../client/src/App.tsx), the outer provider tree also reads well. The hard part starts at `AppContent` and `AppShell`. Searching for `<Route` finds the redirects and secondary pages while missing both primary destinations. Reading only the JSX misses the significance of the first URL.

| Entry or transition | What stays mounted and why it matters |
| --- | --- |
| Open Help directly | The bar, modal, and Help routes work without starting the workspace. Mounting [WorkspaceContextProvider](../../client/src/Context/WorkspaceContext.tsx) would also initialize and prune storage. |
| First non-Help location | The workspace mounts even on Welcome. Returning to Help keeps the workspace alive. |
| Visit either search source | Each source mounts on its first visit. Both can remain mounted behind another route. One shared pin section sits below the active source. |
| Switch workspace tabs | [Workspace](../../client/src/Components/Workspace/Workspace.tsx) distinguishes an assigned pane from a tab actually on screen. TabInstance remembers whether the pane has ever been visible. That last flag enables a restored query, even if the workspace route is hidden. |
| Open `/search`, a legacy search URL, or an unknown path | Resume the last source with FDA as the default, redirect to the corresponding source, or return to Welcome, respectively. |

I would give each decision one visible owner. These are proposed names.

- **App.tsx** keeps the stable query client and ordered global providers. Settings feeds the theme. Workspace stays below the direct Help decision.
- **app/AppRoutes.tsx** makes the destination list readable in one file. Put the two retained route matches beside the ordinary routes and redirects. Keep the direct Help entry decision here. Pass the current source or null and workspace visibility down. Keep a single shell mounted across normal navigation.
- **app/AppShell.tsx** lays out the bar, modal, retained workspace, retained search, and ordinary route content. Put [KeptPage](../../client/src/Components/KeptPage.tsx) beside it because it owns route scroll and visibility. Leave tab visibility with TabInstance.
- **Components/StandaloneSearch/StandaloneSearchHost.tsx** owns visited sources, the FDA-to-NADAC offer, the stable page elements, and the shared pins. Keep the host mounted when the source becomes null. Keep last-source resolution with the redirect in AppRoutes so the redirect works before the host has visited a source.

Within App.tsx, extract the search host first. Its boundary is easy to describe and removes most of the feature-specific state from the shell. Preserve the stable navigation callback, page identities, grid positions, and visibility providers. Moving each retained page into an ordinary route element would lose the state that currently survives navigation.

## 3. Let the caller show who owns pins

Today the same page gets its pins in two different ways.

- **Standalone** goes through AppShell → [StandaloneSearch](../../client/src/Components/Search/StandaloneSearch.tsx) → source provider → FdaSearch or NadacSearch. Both callers pass `pinnedSection={null}`. The real section is a sibling back in AppShell, under [StandalonePinsProvider](../../client/src/Context/StandaloneSearchProviders.tsx).
- **Workspace** goes through TabInstance → registry → [TabProviders](../../client/src/Context/TabProviders.tsx) → the same search page. Omitting the prop creates a section by default inside the tab's own pin provider.

That makes omission meaningful. A third caller has to know it gets a pin section and needs a provider. Make the shared page responsible for the panel and results. Let each host place its own pin section explicitly. A small workspace search wrapper can render the compact page and pins inside the existing provider. Preserve spacing and keep the standalone section outside both source pages. Keep the navigation and action slots, which already show what the caller supplies.

Move the registry next to its only reader, TabInstance. Keep `library/tabType.ts` independent of React components and keep the registry out of any index imported by pages or contexts. The registry comment documents a previous import cycle. Preserve the split between provider components and narrow context readers. Defer changes to the tab model and Collection until the workspace experiment settles.

## 4. Give each kind of data a name and a home

**Navigating away, reloading, and opening a pin exercise three different mechanisms.** A developer debugging a missing value should first identify which one they are following.

| Value | Owner and lifetime |
| --- | --- |
| Startup dates and rules | [useAppInit](../../client/src/hooks/useAppInit.ts) uses the in-memory query client with one hour of freshness. |
| Drug names and labeler lists | [useDrugNames](../../client/src/hooks/useDrugNames.ts) and [useFdaLabelers](../../client/src/hooks/useFdaLabelers.ts) set freshness and garbage collection times to infinity for that client. Typed matches happen locally. |
| Search responses | [useFdaSearch](../../client/src/hooks/useFdaSearchQuery.ts) and [useNadacSearch](../../client/src/hooks/useNadacSearchQuery.ts) key queries by source and load request. Freshness is ten minutes. This sets neither a deletion deadline nor a refresh timer. A reload creates a new query client. |
| Unapplied text and added charts | The panel owns text drafts. The results component owns unpinned chart definitions through [useAddedCharts](../../client/src/hooks/useAddedCharts.ts). Unmounting either component drops its local state even if the query stays cached. |
| Selection and the refined view | The search provider owns selection. The page derives the view from the query and applied criteria. Neither is saved on reload. |
| Standalone Search | Session storage keeps applied criteria by source, FDA detail level, and a separate shared set of pins. Local storage remembers the last source. |
| Workspace and settings | Local storage keeps layout and tab metadata, separate tab records with criteria, applicable detail level and pins, and separate settings. A restored search can request data again. |
| Pinned data | [explorerItems.ts](../../client/src/library/explorerItems.ts) defines snapshots with price points. Charts can include additional loaded dates. Change lists keep shown histories. Pins follow their owner's storage lifetime and can render without a successful search. |

### Trace one FDA search

1. [FdaSearchContext](../../client/src/Context/FdaSearchContext.tsx) supplies applied criteria to [useSearchLoad](../../client/src/hooks/useSearchLoad.ts). `requested` describes what the criteria ask for. `loaded` is also a request. It can cover a wider date range and can exist before any response arrives.
2. `useFdaSearch` uses that request as part of the cache key, widens the outgoing dates, and calls [fdaEndpoints.ts](../../client/src/api/fdaEndpoints.ts). [api/types.ts](../../client/src/api/types.ts) contains mapping functions as well as wire types. The endpoint also fills in missing display values.
3. [FdaSearch](../../client/src/Components/FdaSearch/FdaSearch.tsx) calls `useRefinedFdaSearch` once and passes the view down. Other calls to `useFdaSearch` read status or data for the same key. Counting hook calls does not tell you how many requests occurred.
4. [AddSearchToWorkspace](../../client/src/Components/Search/AddSearchToWorkspace.tsx) and [copySearchToWorkspace](../../client/src/library/workspaceSearch.ts) explain exactly what becomes durable. They copy applied criteria, freeze the requested window, and deep-copy shared pins with the search. The current response stays in memory.

### Changes that would shorten that trace

- Rename `loaded` to `loadRequest` and `requested` to `requestedSearch`. Both contain terms as well as dates. Reserve `data` or `result` for a response. Keep the distinction between the load request and the final wire payload.
- Use named exports `useFdaSearchQuery` and `useNadacSearchQuery` for cache access. Keep the paired `useRefined…Search` names for page views. Today FDA's query hook is a default export and NADAC's is named. Fix `getAdvancedFdaSearchReqults` to `getFdaSearchResults` alongside `getNadacSearchResults`.
- Give the query hooks and `useSearchLoad` one shared query-key builder. The latter independently reconstructs the exact key to detect a 422 refusal. A reader changing the query shape could easily miss that dependency. Keep freshness settings beside the queries and give the shared search duration a specific name.
- Keep [persist.ts](../../client/src/library/persist.ts) as the single public entry point. If splitting it, extract pure criteria and pin readers first, including legacy defaults. Keep key selection, migration, pruning, conflict handling, and write ordering together. Add source-specific standalone load functions so providers can stop passing special tab IDs to workspace-shaped readers. Keep those IDs private to storage.
- Preserve the existing privacy boundary. A general persisted query cache could write both search terms in keys and complete responses to disk. The current [storage guide](../../.agents/skills/persisted-state/SKILL.md) already maps the keys. Link to it from the client map and explain the in-memory cache there.

## 5. Use names that predict where a change belongs

| Current | Proposed | Reason |
| --- | --- | --- |
| `Components/Search/` | `Components/StandaloneSearch/` | All three files support the standalone host. Shared fields already have a home in SearchPanel. |
| `ExplorerGrid/ChartDatesControl` | `ui/DateRangeControl` | Both DatesField and PinnedChartDates use the same presets and custom inputs. Keep their domain rules in the callers. |
| `ExplorerGrid/ExplorerGridItem` | `ExplorerGrid/ExplorerCard` | It renders the common card frame. The grid arranges cards and `ExplorerItem` describes stored data. |
| `Charts/ChartData` | `Charts/ChartDataActions` | The component exposes View data and Download CSV. The name currently sounds like the chart model. |
| `Context/WorkspaceContext.tsx` and `workspaceContexts.ts` | `WorkspaceProvider.tsx` and `workspaceContexts.ts` | Make the component file easy to distinguish from the hooks in file search. Apply the same rule to GlobalModal. PinnedItemsProvider already demonstrates it. |

Two places to verify intent before renaming anything. `Welcome` owns the route, while `OnBoarding` supplies a modal also labeled Welcome. I found the modal registration but no opener in the reviewed source. I also found no consumer of `DataPane`. Check whether either is still wanted before carrying them into a new structure.

Keep the current top-level folders for now. Put route composition in `app/`, feature UI in `Components/`, providers and readers in `Context/`, transport and response mapping in `api/`, React orchestration in `hooks/`, and pure rules beside their tests in `library/`. Treat browser storage as an explicit exception. Use folder indexes for a feature's public exports and direct sibling imports internally. Avoid re-exporting the workspace registry. A wholesale move would change many paths while leaving the ownership questions intact.

## Suggested order and checks

1. Establish the required-provider convention and the page interface for both sources. Check that a missing provider names the dependency, a blank search stays quiet, and two mounted searches with different criteria keep their rows, status, and actions together. Include zero matches and all rows filtered out. These checks need a React render. The existing Node tests cover pure rules, so use a browser or a focused component test for composition.
2. Extract the standalone host and make the route map visible. Walk through direct Help, Welcome → Help, both sources → Workspace → Search, a legacy URL, Back, and the FDA handoff. Check scroll, drafts, and shared pins.
3. Clarify request, response, and view names in both sources together. Check narrowing after a successful load and after a 422. Keep the storage format unchanged. Use `searchCriteria.test.ts`, `workspaceSearch.test.ts`, `explorerItems.test.ts`, and `persist.test.ts` for the pure rules. Verify query subscriptions and reloads in the browser.
4. After the workspace direction is clear, make pin placement explicit and move the registry if it still exists. Check independent tab pins, hidden tabs, reload, and hot updates. Update the client map and affected skill paths in the same change as each move.

The first test of the reorganization is whether a new contributor can answer “What must wrap this component, where do its rows come from, and what happens if I leave something out?” The entry file, types, and an error at the offending call should supply those answers. Apply the same test to finding a route, changing a saved field, and explaining why a pin survives a failed search.
