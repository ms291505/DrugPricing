/*
 * The NADAC search page. It reads its search and its pins from the providers above it, under the
 * app's global ones (App.tsx). Each host supplies both:
 *
 * - Standalone: `StandalonePinsProvider` > `StandaloneNadacProvider` > `NadacSearch`. The host passes
 *   `pinnedSection={null}` and shows one shared section below both sources.
 * - Workspace: `TabInstance` > `NadacTabProvider` (search and pins) > `NadacSearch`. It omits
 *   `pinnedSection`, so the page shows its own.
 *
 * The pin actions need a pin provider even where the section is hidden.
 *
 * A hook reads the providers above the component that calls it, never ones that component renders.
 * So set the providers up in one component and call `useNadacSearchContext` (or a hook that reads
 * it) in a child. Without a provider it throws an error naming the one that's missing.
 * The page itself reads the search once (`useNadacSearchPage`) and passes it down.
 * `NadacOfferContext` is optional: without an offer, the page leaves its draft alone.
 */
export { default } from "./NadacSearch.tsx";
