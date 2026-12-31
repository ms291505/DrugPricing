import type { ComponentProps, ComponentType, ReactNode } from "react";
import { Box } from "@mui/material";
import useFdaSearchPage, { type FdaStandaloneActionProps } from "../../hooks/useFdaSearchPage";
import PinnedSection from "../ExplorerGrid/PinnedSection";
import QueryErrorToast from "../ui/QueryErrorToast";
import SearchResultToast from "../ui/SearchResultToast";
import FdaSearchPanel from "./FdaSearchPanel";
import FdaResults from "./FdaResults";
import FdaSearchIntro from "./FdaSearchIntro";
import { TooManyRowsNotice } from "../ResultsSection";
import type { SearchPanelLayout } from "../SearchPanel";

/** The page's two parts' data: `<FdaSearchPanel panel={panel} />` and `<FdaResults results={results} />`. */
type Layout = {
  panel: ComponentProps<typeof FdaSearchPanel>["panel"],
  results: ComponentProps<typeof FdaResults>["results"],
};

type Props = {
  /** Forces the search panel's layout: a workspace tab is compact. */
  panelLayout?: SearchPanelLayout,
  searchNavigation?: ReactNode,
  /** Standalone Search's action on the search, shown in the panel. The page gives it the search it shows. */
  StandaloneAction?: ComponentType<FdaStandaloneActionProps>,
  /** Standalone Search supplies one shared section below both sources. */
  pinnedSection?: ReactNode,
  /**
   * Arranges the panel and the results, in place of the stacked layout. It can show either or both,
   * and switch between them: the search, its toasts, and the notice for one refused as too large
   * belong to the page. Called during the page's render, so it can't use hooks. See `index.ts`.
   */
  renderLayout?: (layout: Layout) => ReactNode,
};

/** The FDA search page: the panel (search and filters), its results, then the tab's pins. */
export default function FdaSearch({
  panelLayout, searchNavigation, StandaloneAction, pinnedSection = <PinnedSection />, renderLayout,
}: Props) {
  // Read once here and passed down: nothing below the page reads the search or its query again.
  const { panel: search, results, action, feedback } = useFdaSearchPage({ refusalInResults: !renderLayout });
  const panel: Layout["panel"] = {
    ...search,
    layout: panelLayout,
    navigation: searchNavigation,
    standaloneAction: StandaloneAction && <StandaloneAction {...action} />,
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, minHeight: 0, width: "100%" }}>
      {/* Always mounted, so what they do doesn't depend on the panel or the results. */}
      <QueryErrorToast error={feedback.error} />
      <SearchResultToast action={feedback.lastAction} load={feedback.load} failed={feedback.error !== null || feedback.refusal !== null}
        message={feedback.found} />
      {renderLayout ? (
        <>
          <TooManyRowsNotice message={feedback.refusal} />
          {renderLayout({ panel, results })}
        </>
      ) : (
        <>
          <FdaSearchPanel panel={panel} />
          <FdaSearchIntro criteria={results.criteria} />
          <FdaResults results={results} />
        </>
      )}
      {/* Pinned items render from their snapshots, so they show even when the tab's search is
          missing, still loading, or failing. */}
      {pinnedSection}
    </Box>
  );
}
