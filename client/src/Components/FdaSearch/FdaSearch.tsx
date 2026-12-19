import type { ComponentType, ReactNode } from "react";
import { Box } from "@mui/material";
import useFdaSearchPage, { type FdaStandaloneActionProps } from "../../hooks/useFdaSearchPage";
import PinnedSection from "../ExplorerGrid/PinnedSection";
import { isTooManyRows } from "../../library/apiErrors";
import QueryErrorToast from "../ui/QueryErrorToast";
import FdaSearchPanel from "./FdaSearchPanel";
import FdaResults from "./FdaResults";
import FdaSearchIntro from "./FdaSearchIntro";
import type { SearchPanelLayout } from "../SearchPanel";

type Props = {
  /** Forces the search panel's layout: a workspace tab is compact. */
  panelLayout?: SearchPanelLayout,
  searchNavigation?: ReactNode,
  /** Standalone Search's action on the search, shown in the panel. The page gives it the search it shows. */
  StandaloneAction?: ComponentType<FdaStandaloneActionProps>,
  /** Standalone Search supplies one shared section below both sources. */
  pinnedSection?: ReactNode,
};

/** The FDA search page: the panel (search and filters), its results, then the tab's pins. */
export default function FdaSearch({ panelLayout, searchNavigation, StandaloneAction, pinnedSection = <PinnedSection /> }: Props) {
  // Read once here and passed down: nothing below the page reads the search or its query again.
  const { panel, results, action } = useFdaSearchPage();
  const { error } = results;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, minHeight: 0, width: "100%" }}>
      {/* A too-large search explains itself above the results (`TooManyRowsNotice`). */}
      <QueryErrorToast error={isTooManyRows(error) ? null : error} />
      <FdaSearchPanel panel={{
        ...panel,
        layout: panelLayout,
        navigation: searchNavigation,
        standaloneAction: StandaloneAction && <StandaloneAction {...action} />,
      }} />
      <FdaSearchIntro criteria={results.criteria} />
      <FdaResults results={results} />
      {/* Pinned items render from their snapshots, so they show even when the tab's search is
          missing, still loading, or failing. */}
      {pinnedSection}
    </Box>
  );
}
