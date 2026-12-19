import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import type { GridRowSelectionModel } from "@mui/x-data-grid";
import type { FdaCriteria, FdaLoad, FdaTerms } from "../library/searchCriteria";
import type { FdaResultDetailLevel } from "../library/types";

// The provider is `FdaSearchContextProvider` (`FdaSearchContext.tsx`); this module holds no
// components (see "Keep imports acyclic and provider modules component-only" in client/AGENTS.md).

export type FdaSearchContextType = {
  /** The applied criteria. Every field applies at once but the text terms, which change through `search`. */
  criteria: FdaCriteria;
  setCriteria: Dispatch<SetStateAction<FdaCriteria>>;
  /** The Search button: applies the form's text terms. */
  search: (fields: FdaTerms) => void;
  /** Clear search: every field back to a new tab's, so nothing loads. Pins and the tab stay. */
  clearSearch: () => void;
  /** What the criteria ask for; its dates clip the result. See `useSearchLoad`. */
  requested: FdaLoad | null;
  /** The load the query fetches: `requested`, or a wider one that holds it. Set before any response. */
  load: FdaLoad | null;
  /** What the user's last Search asked for; the result toasts' key. */
  lastSearch: FdaLoad | null;
  /** True while a Search waits for app-init. */
  waiting: boolean;
  fdaResultDetailLevel: FdaResultDetailLevel
  /** Also clears `selectedRows`, whose ids mean different things at each level. */
  setFdaResultDetailLevel: (level: FdaResultDetailLevel) => void;
  selectedRows: GridRowSelectionModel;
  setSelectedRows: Dispatch<SetStateAction<GridRowSelectionModel>>;
  /** False while the tab hasn't been shown yet; `useFdaSearchQuery` waits for it. */
  searchEnabled: boolean;
}

export type FdaSearchInitialState = {
  criteria: FdaCriteria,
  detailLevel: FdaResultDetailLevel,
};

/** Undefined means no provider. Read it through `useFdaSearchContext`; only the provider imports it. */
export const FdaSearchContext = createContext<FdaSearchContextType | undefined>(undefined);
FdaSearchContext.displayName = "FdaSearch";

/**
 * The nearest search above the calling component. Throws without a provider. A provider's own
 * null values aren't errors: `requested` and `load` are null without a search and until app-init
 * settles.
 */
export const useFdaSearchContext = (): FdaSearchContextType => {
  const value = useContext(FdaSearchContext);
  if (value === undefined) {
    throw new Error("useFdaSearchContext requires FdaSearchContextProvider above the calling component.");
  }
  return value;
};
