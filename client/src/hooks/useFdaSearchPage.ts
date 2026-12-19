import { useMemo } from "react";
import { useFdaSearchContext, type FdaSearchContextType } from "../Context/fdaSearchContexts";
import type { DateWindow } from "../library/dates";
import { splitSearchError, type SearchFeedback } from "../library/searchFeedback";
import { FDA_ROW_NOUNS, foundMessage } from "../library/searchToasts";
import { searchStatus, type SearchStatus } from "../library/searchStatus";
import { fdaRowCount, type FdaCriteria } from "../library/searchCriteria";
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
    /**
     * Why the server refused the search as too large, or null. Undefined in a custom layout, whose
     * page says it, so the results don't mount a notice of their own.
     */
    refusal: string | null | undefined,
    /** Rows in the table. */
    rowCount: number,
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
 *
 * @param refusalInResults - whether the results say the search was refused as too large. False for
 *   a custom layout, whose page says it, so it shows without the results and never twice.
 */
export default function useFdaSearchPage({ refusalInResults = true }: { refusalInResults?: boolean } = {}) {
  const {
    criteria, setCriteria, search, clearSearch, requested, load, lastSearch, lastAction, waiting,
    fdaResultDetailLevel: detailLevel, setFdaResultDetailLevel: setDetailLevel, selectedRows, setSelectedRows, searchEnabled,
  } = useFdaSearchContext();
  const { data, isLoading, isSuccess, isError, error, refetch } = useFdaSearchQuery({ load, searchEnabled });
  const view = useRefinedFdaSearch({ data, criteria, requested, detailLevel });
  const rowCount = useMemo(() => fdaRowCount({ products: view.products }, detailLevel), [view.products, detailLevel]);
  const errors = splitSearchError(error);
  const shownRefusal = refusalInResults ? errors.refusal : undefined;

  const panel: FdaPanelInputs = {
    criteria, setCriteria, search, clearSearch, waiting,
    options: view.options, hidden: view.hidden,
    isLoading, isError, retry: () => void refetch(),
  };
  const results = useMemo((): FdaResultsInputs => ({
    view, data, load, isLoading, isSuccess, refusal: shownRefusal, rowCount,
    criteria, setCriteria, selectedRows, setSelectedRows, detailLevel, setDetailLevel, lastSearch,
  }), [view, data, load, isLoading, isSuccess, shownRefusal, rowCount, criteria, setCriteria, selectedRows, setSelectedRows, detailLevel, setDetailLevel, lastSearch]);
  const action: FdaStandaloneActionProps = { criteria, dates: requested?.dates, detailLevel, status: searchStatus(load, isSuccess) };

  const feedback: SearchFeedback = {
    ...errors, lastAction, load, found: isSuccess ? foundMessage(rowCount, view.hidden.total, FDA_ROW_NOUNS[detailLevel]) : null,
  };

  return { panel, results, action, feedback };
}
