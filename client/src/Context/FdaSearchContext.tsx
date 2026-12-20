import { useCallback, useState, type ReactNode } from "react";
import { DEFAULT_FDA_DETAIL_LEVEL, type FdaResultDetailLevel } from "../library/types";
import type { GridRowSelectionModel } from "@mui/x-data-grid";
import { applyFdaSearch, createFdaCriteria, fdaLoadHolds, fdaLoadRequest, type FdaTerms } from "../library/searchCriteria";
import useSearchLoad from "../hooks/useSearchLoad";
import { FdaSearchContext, type FdaSearchInitialState } from "./fdaSearchContexts";

type ProviderProps = {
  children: ReactNode,
  /** State restored from storage; the search re-runs from `criteria`. */
  initial?: FdaSearchInitialState,
  searchEnabled?: boolean,
};

export const FdaSearchContextProvider = ({ children, initial, searchEnabled = true }: ProviderProps) => {
  const { criteria, setCriteria, search: runSearch, clear, requested, load, lastSearch, lastAction, waiting } = useSearchLoad(
    initial?.criteria ?? createFdaCriteria(), fdaLoadRequest, applyFdaSearch, "fda", fdaLoadHolds);
  const [fdaResultDetailLevel, setDetailLevelState] = useState<FdaResultDetailLevel>(initial?.detailLevel ?? DEFAULT_FDA_DETAIL_LEVEL);

  const [selectedRows, setSelectedRows] = useState<GridRowSelectionModel>({ type: "include", ids: new Set() });

  // Product rows are keyed by product NDC and package rows by package NDC, so a selection
  // from one level means nothing at the other. Clearing here covers every way the level changes.
  const setFdaResultDetailLevel = useCallback((level: FdaResultDetailLevel) => {
    if (level === fdaResultDetailLevel) return;
    setDetailLevelState(level);
    setSelectedRows({ type: "include", ids: new Set() });
  }, [fdaResultDetailLevel]);

  // A new search clears the selection, as Clear search does: its rows are another search's. A
  // restored tab's first load and a change of dates don't come through here.
  const search = useCallback((fields: FdaTerms) => {
    const actionId = runSearch(fields);
    setSelectedRows({ type: "include", ids: new Set() });
    return actionId;
  }, [runSearch]);

  const clearSearch = useCallback(() => {
    clear(createFdaCriteria());
    setSelectedRows({ type: "include", ids: new Set() });
  }, [clear]);

  return (
    <FdaSearchContext.Provider value={{
      criteria,
      setCriteria,
      search,
      clearSearch,
      requested,
      load,
      lastSearch,
      lastAction,
      waiting,
      fdaResultDetailLevel,
      setFdaResultDetailLevel,
      selectedRows,
      setSelectedRows,
      searchEnabled,
    }}>
      {children}
    </FdaSearchContext.Provider>
  );
};
