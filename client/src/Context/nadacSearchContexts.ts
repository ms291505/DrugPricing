import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import type { GridRowSelectionModel } from "@mui/x-data-grid";
import type { SearchAction } from "../library/searchAction";
import type { NadacCriteria, NadacLoad, NadacTerms } from "../library/searchCriteria";

// The provider is `NadacSearchContextProvider` (`NadacSearchContext.tsx`); this module holds no
// components (see "Keep imports acyclic and provider modules component-only" in client/AGENTS.md).

export type NadacSearchContextType = {
  /** The applied criteria. Every field applies at once but the text terms, which change through `search`. */
  criteria: NadacCriteria;
  setCriteria: Dispatch<SetStateAction<NadacCriteria>>;
  /** Runs a search for these text terms, as the Search button does. Returns its action's id (`lastAction`). */
  search: (fields: NadacTerms) => number;
  /** Clear search: every field back to a new tab's, so nothing loads. Pins and the tab stay. */
  clearSearch: () => void;
  /** What the criteria ask for; its dates clip the result. See `useSearchLoad`. */
  requested: NadacLoad | null;
  /** The load the query fetches: `requested`, or a wider one that holds it. Set before any response. */
  load: NadacLoad | null;
  /** What the user's last Search asked for; the added charts reset with it. */
  lastSearch: NadacLoad | null;
  /** The user's last Search or Clear search, which the result toast announces or takes down. */
  lastAction: SearchAction | null;
  /** True while a Search waits for app-init. */
  waiting: boolean;
  selectedRows: GridRowSelectionModel;
  setSelectedRows: Dispatch<SetStateAction<GridRowSelectionModel>>;
  /** False while the tab hasn't been shown yet; `useNadacSearchQuery` waits for it. */
  searchEnabled: boolean;
}

export type NadacSearchInitialState = {
  criteria: NadacCriteria,
};

/** Undefined means no provider. Read it through `useNadacSearchContext`; only the provider imports it. */
export const NadacSearchContext = createContext<NadacSearchContextType | undefined>(undefined);
NadacSearchContext.displayName = "NadacSearch";

/**
 * The nearest search above the calling component. Throws without a provider. A provider's own
 * null values aren't errors: `requested` and `load` are null without a search and until app-init
 * settles.
 */
export const useNadacSearchContext = (): NadacSearchContextType => {
  const value = useContext(NadacSearchContext);
  if (value === undefined) {
    throw new Error("useNadacSearchContext requires NadacSearchContextProvider above the calling component.");
  }
  return value;
};
