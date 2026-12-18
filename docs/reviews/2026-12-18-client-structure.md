# Finding your way through the client

Static review of `dev` at `9fcd423`, December 18, 2026. Paths below start at `client/src/` unless linked. The review covers how developers and agents find code, trace ownership, and predict where a change belongs. It excludes the working tree experiment and makes no assumptions about the outcome of [Workspace redo](../future-work.md#workspace-redo-2026-11-01).

**Start with the two places where a developer has to reconstruct the component tree.** One is the route that keeps pages alive. The other is the choice of who owns pins. Keep the existing FDA and NADAC page structure. It already teaches a reader where to look on the other page.

## What a reader can predict today

| Task | Where I would start | What I found |
| --- | --- | --- |
| Change the FDA results layout | [FdaResults](../../client/src/Components/FdaSearch/FdaResults.tsx) | Direct hit. The matching NADAC file exists. Both pages assemble a panel, results, and pins, with shared frames in SearchPanel and ResultsSection. |
| Find the page at `/search/fda` | [App](../../client/src/App.tsx), then a Route element | There is no such element. A match, a visited set, a memoized element, and a wrapper in `Components/Search/` lead to the page. |
| Find what goes inside a workspace tab | [TabInstance](../../client/src/Components/Workspace/TabInstance.tsx) | One lookup gives both provider and content. The surprising part is finding that UI wiring in [library/tabTypeRegistry.ts](../../client/src/library/tabTypeRegistry.ts). |
| Change the preset buttons in the search form | [DatesField](../../client/src/Components/SearchPanel/DatesField.tsx) | The shared control lives under ExplorerGrid and has “Chart” in its name. |
| Find the saved FDA results | [persist.ts](../../client/src/library/persist.ts) | The tab stores instructions to repeat the search. A pin can separately contain historical prices. The distinction only becomes clear after following both readers. |

The [client guide](../../client/AGENTS.md) is useful once a reader knows which concept to look up. The convention worth extending is that a feature has a recognizable entry file, smaller components named for their job, and pure rules with adjacent tests. The biggest gaps occur where two features meet.

## 1. Make the route map and page lifetimes readable together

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

The first extraction I would make is the search host. Its boundary is easy to describe and removes most of the feature-specific state from the shell. Preserve the stable navigation callback, page identities, grid positions, and visibility providers. Moving each retained page into an ordinary route element would lose the state that currently survives navigation.

## 2. Let the caller show who owns pins

Today the same page gets its pins in two different ways.

- **Standalone** goes through AppShell → [StandaloneSearch](../../client/src/Components/Search/StandaloneSearch.tsx) → source provider → FdaSearch or NadacSearch. Both callers pass `pinnedSection={null}`. The real section is a sibling back in AppShell, under [StandalonePinsProvider](../../client/src/Context/StandaloneSearchProviders.tsx).
- **Workspace** goes through TabInstance → registry → [TabProviders](../../client/src/Context/TabProviders.tsx) → the same search page. Omitting the prop creates a section by default inside the tab's own pin provider.

That makes omission meaningful. A third caller has to know it gets a pin section and needs a provider. Make the shared page responsible for the panel and results. Let each host place its own pin section explicitly. A small workspace search wrapper can render the compact page and pins inside the existing provider. Preserve spacing and keep the standalone section outside both source pages. Keep the navigation and action slots, which already show what the caller supplies.

Move the registry next to its only reader, TabInstance. Keep `library/tabType.ts` independent of React components and keep the registry out of any index imported by pages or contexts. The registry comment documents a previous import cycle. Preserve the split between provider components and narrow context readers. Defer changes to the tab model and Collection until the workspace experiment settles.

## 3. Give each kind of data a name and a home

**Navigating away, reloading, and opening a pin exercise three different mechanisms.** A developer debugging a missing value should first identify which one they are following.

| Value | Owner and lifetime |
| --- | --- |
| Startup dates and rules | [useAppInit](../../client/src/hooks/useAppInit.ts) uses the in-memory query client with one hour of freshness. |
| Drug names and labeler lists | [useDrugNames](../../client/src/hooks/useDrugNames.ts) and [useFdaLabelers](../../client/src/hooks/useFdaLabelers.ts) set freshness and garbage collection times to infinity for that client. Typed matches happen locally. |
| Search responses | [useFdaSearch](../../client/src/hooks/useFdaSearch.ts) and [useNadacSearch](../../client/src/hooks/useNadacSearch.ts) key queries by source and load request. Freshness is ten minutes. This sets neither a deletion deadline nor a refresh timer. A reload creates a new query client. |
| Drafts, selection, and the refined view | Mounted components and contexts retain transient state. The page computes the view from the loaded result and applied criteria. Reloading loses selection and unapplied edits. |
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

## 4. Use names that predict where a change belongs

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

1. Extract the standalone host and make the route map visible. Walk through direct Help, Welcome → Help, both sources → Workspace → Search, a legacy URL, Back, and the FDA handoff. Check scroll, drafts, and shared pins.
2. Clarify request, response, and view names in both sources together. Check narrowing after a successful load and after a 422. Keep the storage format unchanged. Use `searchCriteria.test.ts`, `workspaceSearch.test.ts`, `explorerItems.test.ts`, and `persist.test.ts` for the pure rules. Verify query subscriptions and reloads in the browser.
3. After the workspace direction is clear, make pin placement explicit and move the registry if it still exists. Check independent tab pins, hidden tabs, reload, and hot updates. Update the client map and affected skill paths in the same change as each move.

A useful test of the reorganization is to ask a new contributor to find where to change a route, where to change a saved field, and why a pin survives a failed search. Each answer should start at one obvious file and follow named imports to the owner.
