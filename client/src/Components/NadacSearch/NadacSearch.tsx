import type { ComponentProps, ComponentType, ReactNode } from "react";
import Box from "@mui/material/Box";
import useNadacSearchPage, { type NadacStandaloneActionProps } from "../../hooks/useNadacSearchPage.ts";
import QueryErrorToast from "../ui/QueryErrorToast.tsx";
import SearchResultToast from "../ui/SearchResultToast.tsx";
import PinnedSection from "../ExplorerGrid/PinnedSection";
import NadacSearchPanel from "./NadacSearchPanel";
import NadacResults from "./NadacResults";
import { TooManyRowsNotice } from "../ResultsSection";
import NadacTitleCorrection from "./NadacTitleCorrection";
import type { SearchPanelLayout } from "../SearchPanel";

/** The page's two parts' data: `<NadacSearchPanel panel={panel} />` and `<NadacResults results={results} />`. */
type Layout = {
  panel: ComponentProps<typeof NadacSearchPanel>["panel"],
  results: ComponentProps<typeof NadacResults>["results"],
};

type Props = {
  /** Forces the search panel's layout: a workspace tab is compact. */
  panelLayout?: SearchPanelLayout,
  searchNavigation?: ReactNode,
  /** Standalone Search's action on the search, shown in the panel. The page gives it the search it shows. */
  StandaloneAction?: ComponentType<NadacStandaloneActionProps>,
  /** Standalone Search supplies one shared section below both sources. */
  pinnedSection?: ReactNode,
  /**
   * Arranges the panel and the results, in place of the stacked layout. It can show either or both,
   * and switch between them: the search, its toasts, and the notice for one refused as too large
   * belong to the page. Called during the page's render, so it can't use hooks. See `index.ts`.
   */
  renderLayout?: (layout: Layout) => ReactNode,
};

/** The NADAC search page: the panel (search and filters), its results, then the tab's pins. */
export default function NadacSearch({
  panelLayout, searchNavigation, StandaloneAction, pinnedSection = <PinnedSection />, renderLayout,
}: Props) {
  // Read once here and passed down: nothing below the page reads the search or its query again.
  const { panel: search, results, action, feedback } = useNadacSearchPage({ refusalInResults: !renderLayout });
  const panel: Layout["panel"] = {
    ...search,
    layout: panelLayout,
    navigation: searchNavigation,
    standaloneAction: StandaloneAction && <StandaloneAction {...action} />,
  };

  return (
    <>
      {/* Always mounted, so what they do doesn't depend on the panel or the results. */}
      <QueryErrorToast error={feedback.error} />
      <SearchResultToast action={feedback.lastAction} load={feedback.load} failed={feedback.error !== null || feedback.refusal !== null}
        message={feedback.found} />
      <NadacTitleCorrection criteria={results.criteria} />
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, width: "100%" }}>
        {renderLayout ? (
          <>
            <TooManyRowsNotice message={feedback.refusal} />
            {renderLayout({ panel, results })}
          </>
        ) : (
          <>
            <NadacSearchPanel panel={panel} />
            <NadacResults results={results} />
          </>
        )}
        {pinnedSection}
      </Box>
    </>
  );
}
