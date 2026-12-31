/*
 * The FDA search page. It reads its search and its pins from the providers above it, under the
 * app's global ones (App.tsx). Each host supplies both:
 *
 * - Standalone: `StandalonePinsProvider` > `StandaloneFdaProvider` > `FdaSearch`. The host passes
 *   `pinnedSection={null}` and shows one shared section below both sources.
 * - Workspace: `TabInstance` > `FdaTabProvider` (search and pins) > `FdaSearch`. It omits
 *   `pinnedSection`, so the page shows its own.
 *
 * The pin actions need a pin provider even where the section is hidden.
 *
 * A hook reads the providers above the component that calls it, never ones that component renders.
 * So set the providers up in one component and call `useFdaSearchContext` (or a hook that reads
 * it) in a child. Without a provider it throws an error naming the one that's missing.
 * The page itself reads the search once (`useFdaSearchPage`) and passes it down.
 * `TryNadacContext` is optional: without it, the page doesn't offer the NADAC search.
 *
 * By default the page stacks its panel and results. `renderLayout` arranges them instead, and gets
 * the data for each. A host that shows one at a time, and places the pins itself:
 *
 *   <FdaSearch
 *     pinnedSection={null}
 *     renderLayout={({ panel, results }) => (
 *       showResults
 *         ? <FdaResults results={results} />
 *         : <FdaSearchPanel panel={panel} />
 *     )}
 *   />
 *
 * Keep the page and its providers mounted while switching: they hold the search and its selection,
 * show its errors, and announce its result once. A part that unmounts loses only its own state: the
 * panel's unapplied text, or the results' unpinned charts. To keep those, mount both and hide one.
 * A custom layout leaves out the intro line under the panel.
 */
export { default } from "./FdaSearch.tsx";
export { default as FdaResults } from "./FdaResults.tsx";
export { default as FdaSearchPanel } from "./FdaSearchPanel.tsx";
