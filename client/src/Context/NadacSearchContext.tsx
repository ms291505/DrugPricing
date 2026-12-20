import { useCallback, useState, type ReactNode } from "react";
import type { GridRowSelectionModel } from "@mui/x-data-grid";
import { applyNadacSearch, createNadacCriteria, nadacLoadRequest, type NadacTerms } from "../library/searchCriteria";
import useSearchLoad from "../hooks/useSearchLoad";
import { NadacSearchContext, type NadacSearchInitialState } from "./nadacSearchContexts";

type ProviderProps = {
  children: ReactNode,
  /** State restored from storage; the search re-runs from `criteria`. */
  initial?: NadacSearchInitialState,
  searchEnabled?: boolean,
};

/**
 * A NADAC search tab's criteria and selection. The result itself isn't held here: it is derived
 * from the query (`useRefinedNadacSearch`).
 */
export const NadacSearchContextProvider = ({ children, initial, searchEnabled = true }: ProviderProps) => {
  const [selectedRows, setSelectedRows] = useState<GridRowSelectionModel>({ type: "include", ids: new Set() })
  const { criteria, setCriteria, search: runSearch, clear, requested, load, lastSearch, lastAction, waiting } = useSearchLoad(
    initial?.criteria ?? createNadacCriteria(), nadacLoadRequest, applyNadacSearch, "nadac");
  // A new search clears the selection, as Clear search does: its rows are another search's. A
  // restored tab's first load and a change of dates don't come through here.
  const search = useCallback((fields: NadacTerms) => {
    const actionId = runSearch(fields);
    setSelectedRows({ type: "include", ids: new Set() });
    return actionId;
  }, [runSearch]);

  const clearSearch = useCallback(() => {
    clear(createNadacCriteria());
    setSelectedRows({ type: "include", ids: new Set() });
  }, [clear]);

  return (
    <NadacSearchContext.Provider value={{
      criteria,
      setCriteria,
      search,
      clearSearch,
      requested,
      load,
      lastSearch,
      lastAction,
      waiting,
      selectedRows,
      setSelectedRows,
      searchEnabled,
    }}>
      {children}
    </NadacSearchContext.Provider>
  );
};
