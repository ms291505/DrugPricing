import type { ComponentType, ReactNode } from "react";
import Box from "@mui/material/Box";
import useNadacSearchPage, { type NadacStandaloneActionProps } from "../../hooks/useNadacSearchPage.ts";
import { isTooManyRows } from "../../library/apiErrors";
import QueryErrorToast from "../ui/QueryErrorToast.tsx";
import PinnedSection from "../ExplorerGrid/PinnedSection";
import NadacSearchPanel from "./NadacSearchPanel";
import NadacResults from "./NadacResults";
import type { SearchPanelLayout } from "../SearchPanel";

type Props = {
  /** Forces the search panel's layout: a workspace tab is compact. */
  panelLayout?: SearchPanelLayout,
  searchNavigation?: ReactNode,
  /** Standalone Search's action on the search, shown in the panel. The page gives it the search it shows. */
  StandaloneAction?: ComponentType<NadacStandaloneActionProps>,
  /** Standalone Search supplies one shared section below both sources. */
  pinnedSection?: ReactNode,
};

/** The NADAC search page: the panel (search and filters), its results, then the tab's pins. */
export default function NadacSearch({ panelLayout, searchNavigation, StandaloneAction, pinnedSection = <PinnedSection /> }: Props) {
  // Read once here and passed down: nothing below the page reads the search or its query again.
  const { panel, results, action } = useNadacSearchPage();
  const { error } = results;

  return (
    <>
      {/* A too-large search explains itself above the results (`TooManyRowsNotice`). */}
      <QueryErrorToast error={isTooManyRows(error) ? null : error} />
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, width: "100%" }}>
        <NadacSearchPanel panel={{
          ...panel,
          layout: panelLayout,
          navigation: searchNavigation,
          standaloneAction: StandaloneAction && <StandaloneAction {...action} />,
        }} />
        <NadacResults results={results} />
        {pinnedSection}
      </Box>
    </>
  );
}
