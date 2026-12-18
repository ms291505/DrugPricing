import { FdaSearchContextProvider } from "../../Context/FdaSearchContext";
import { useState, type ReactNode } from "react";
import { Box } from "@mui/material";
import useFdaSearch, { useRefinedFdaSearch } from "../../hooks/useFdaSearch";
import { isTooManyRows } from "../../library/apiErrors";
import QueryErrorToast from "../ui/QueryErrorToast";
import FdaSearchPanel from "../FdaSearch/FdaSearchPanel";
import FdaResults from "../FdaSearch/FdaResults";
import FdaSearchIntro from "../FdaSearch/FdaSearchIntro";
import type { SearchPanelLayout } from "../SearchPanel";

type Props = {
  /** Forces the search panel's layout: a workspace tab is compact. */
  panelLayout?: SearchPanelLayout,
  searchNavigation?: ReactNode,
  standaloneAction?: ReactNode,
  /** Standalone Search supplies one shared section below both sources. */
};

export default function SearchViewer({ panelLayout, searchNavigation, standaloneAction, }: Props) {
  const [resultsVisible, setResultsVisible] = useState(false);

  const toggleResultsVisible = () => {
    setResultsVisible(prev => !prev);
  }

  const { error } = useFdaSearch();
  // The result as the page shows it, computed once here and passed down.
  const view = useRefinedFdaSearch();

  return (
    <FdaSearchContextProvider>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, minHeight: 0, width: "100%" }}>
        <Box><button onClick={toggleResultsVisible}>Switch</button></Box>
        {/* A too-large search explains itself above the results (`TooManyRowsNotice`). */}
        <QueryErrorToast error={isTooManyRows(error) ? null : error} />
        {resultsVisible
          ?
          <FdaResults view={view} />
          : <>
            <FdaSearchPanel view={view} layout={"compact"} navigation={searchNavigation} standaloneAction={standaloneAction} />
            <FdaSearchIntro />
          </>
        }
      </Box>
    </FdaSearchContextProvider>
  );
}

