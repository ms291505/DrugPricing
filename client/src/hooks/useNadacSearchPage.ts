import { useMemo } from "react";
import { useNadacSearchContext, type NadacSearchContextType } from "../Context/nadacSearchContexts";
import type { DateWindow } from "../library/dates";
import { searchStatus, type SearchStatus } from "../library/searchStatus";
import type { NadacCriteria } from "../library/searchCriteria";
import type { NadacSearchResult } from "../api/types";
import { useNadacSearchQuery, useRefinedNadacSearch, type NadacResultView } from "./useNadacSearchQuery";

/** What the NADAC search panel shows and does. */
export type NadacPanelInputs =
  & Pick<NadacSearchContextType, "criteria" | "setCriteria" | "search" | "clearSearch" | "waiting">
  & Pick<NadacResultView, "options" | "hidden">
  & {
    isLoading: boolean,
    isError: boolean,
    /** Runs the search on screen again, after it failed. */
    retry: () => void,
  };

/** What the NADAC results show and do. The rows, status, selection and criteria are one search's. */
export type NadacResultsInputs =
  & Pick<NadacSearchContextType, "criteria" | "setCriteria" | "load" | "lastSearch" | "selectedRows" | "setSelectedRows">
  & {
    /** The result as the page shows it. */
    view: NadacResultView,
    /** The response itself, before it's clipped or refined: chart provenance reads it. */
    data: NadacSearchResult | undefined,
    isLoading: boolean,
    isSuccess: boolean,
    error: Error | null,
  };

/** What the standalone host's action on the search gets (`NadacSearch`'s `StandaloneAction`). */
export type NadacStandaloneActionProps = {
  criteria: NadacCriteria,
  /** The dates asked for, which a wider load may hold; undefined without a search. */
  dates: DateWindow | undefined,
  status: SearchStatus,
};

/**
 * The NADAC page's one read of its search, its query, and its refined result. Everything below the
 * page takes these groups as props and never reads the search again, so a page's rows, status and
 * actions can't come from two searches. Call it once per page, under the search provider.
 *
 * `results` keeps its identity until something in it changes, for the memoized `NadacResults`.
 */
export default function useNadacSearchPage() {
  const {
    criteria, setCriteria, search, clearSearch, requested, load, lastSearch, waiting, selectedRows, setSelectedRows, searchEnabled,
  } = useNadacSearchContext();
  const { data, isLoading, isSuccess, isError, error, refetch } = useNadacSearchQuery({ load, searchEnabled });
  const view = useRefinedNadacSearch({ data, criteria, requested });

  const panel: NadacPanelInputs = {
    criteria, setCriteria, search, clearSearch, waiting,
    options: view.options, hidden: view.hidden,
    isLoading, isError, retry: () => void refetch(),
  };
  const results = useMemo((): NadacResultsInputs => ({
    view, data, load, isLoading, isSuccess, error,
    criteria, setCriteria, selectedRows, setSelectedRows, lastSearch,
  }), [view, data, load, isLoading, isSuccess, error, criteria, setCriteria, selectedRows, setSelectedRows, lastSearch]);
  const action: NadacStandaloneActionProps = { criteria, dates: requested?.dates, status: searchStatus(load, isSuccess) };

  return { panel, results, action };
}
