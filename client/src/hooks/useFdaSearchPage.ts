import { useMemo } from "react";
import { useFdaSearchContext, type FdaSearchContextType } from "../Context/fdaSearchContexts";
import type { DateWindow } from "../library/dates";
import { searchStatus, type SearchStatus } from "../library/searchStatus";
import type { FdaCriteria } from "../library/searchCriteria";
import type { FdaProductSearchResult, FdaResultDetailLevel } from "../library/types";
import { useFdaSearchQuery, useRefinedFdaSearch, type FdaResultView } from "./useFdaSearchQuery";

/** What the FDA search panel shows and does. */
export type FdaPanelInputs =
  & Pick<FdaSearchContextType, "criteria" | "setCriteria" | "search" | "clearSearch" | "waiting">
  & Pick<FdaResultView, "options" | "hidden">
  & {
    isLoading: boolean,
    isError: boolean,
    /** Runs the search on screen again, after it failed. */
    retry: () => void,
  };

/** What the FDA results show and do. The rows, status, selection and criteria are one search's. */
export type FdaResultsInputs =
  & Pick<FdaSearchContextType, "criteria" | "setCriteria" | "load" | "lastSearch" | "selectedRows" | "setSelectedRows">
  & {
    /** The result as the page shows it. */
    view: FdaResultView,
    /** The response itself, before it's clipped or refined: chart provenance and the NADAC handoff read it. */
    data: FdaProductSearchResult | undefined,
    isLoading: boolean,
    isSuccess: boolean,
    error: Error | null,
    detailLevel: FdaResultDetailLevel,
    setDetailLevel: (level: FdaResultDetailLevel) => void,
  };

/** What the standalone host's action on the search gets (`FdaSearch`'s `StandaloneAction`). */
export type FdaStandaloneActionProps = {
  criteria: FdaCriteria,
  /** The dates asked for, which a wider load may hold; undefined without a search. */
  dates: DateWindow | undefined,
  detailLevel: FdaResultDetailLevel,
  status: SearchStatus,
};

/**
 * The FDA page's one read of its search, its query, and its refined result. Everything below the
 * page takes these groups as props and never reads the search again, so a page's rows, status and
 * actions can't come from two searches. Call it once per page, under the search provider.
 *
 * `results` keeps its identity until something in it changes, for the memoized `FdaResults`.
 */
export default function useFdaSearchPage() {
  const {
    criteria, setCriteria, search, clearSearch, requested, load, lastSearch, waiting,
    fdaResultDetailLevel: detailLevel, setFdaResultDetailLevel: setDetailLevel, selectedRows, setSelectedRows, searchEnabled,
  } = useFdaSearchContext();
  const { data, isLoading, isSuccess, isError, error, refetch } = useFdaSearchQuery({ load, searchEnabled });
  const view = useRefinedFdaSearch({ data, criteria, requested, detailLevel });

  const panel: FdaPanelInputs = {
    criteria, setCriteria, search, clearSearch, waiting,
    options: view.options, hidden: view.hidden,
    isLoading, isError, retry: () => void refetch(),
  };
  const results = useMemo((): FdaResultsInputs => ({
    view, data, load, isLoading, isSuccess, error,
    criteria, setCriteria, selectedRows, setSelectedRows, detailLevel, setDetailLevel, lastSearch,
  }), [view, data, load, isLoading, isSuccess, error, criteria, setCriteria, selectedRows, setSelectedRows, detailLevel, setDetailLevel, lastSearch]);
  const action: FdaStandaloneActionProps = { criteria, dates: requested?.dates, detailLevel, status: searchStatus(load, isSuccess) };

  return { panel, results, action };
}
