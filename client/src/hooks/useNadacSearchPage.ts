import { useMemo } from "react";
import { useNadacSearchContext, type NadacSearchContextType } from "../Context/nadacSearchContexts";
import type { DateWindow } from "../library/dates";
import { splitSearchError, type SearchFeedback } from "../library/searchFeedback";
import { NADAC_ROW_NOUN, foundMessage } from "../library/searchToasts";
import { searchStatus, type SearchStatus } from "../library/searchStatus";
import type { NadacCriteria, NadacTerms } from "../library/searchCriteria";
import type { NadacSearchResult } from "../api/types";
import useNadacOffer from "./useNadacOffer";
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
    /** Terms a handoff from FDA puts in the draft, until the panel takes them (`useNadacOffer`). */
    draftUpdate: NadacTerms | null,
    /** Call once the draft has them, so they aren't put there again. */
    onDraftUpdated: () => void,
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
    /**
     * Why the server refused the search as too large, or null. Undefined in a custom layout, whose
     * page says it, so the results don't mount a notice of their own.
     */
    refusal: string | null | undefined,
    /** Rows in the table. */
    rowCount: number,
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
 *
 * @param refusalInResults - whether the results say the search was refused as too large. False for
 *   a custom layout, whose page says it, so it shows without the results and never twice.
 */
export default function useNadacSearchPage({ refusalInResults = true }: { refusalInResults?: boolean } = {}) {
  const {
    criteria, setCriteria, search, clearSearch, requested, load, lastSearch, lastAction, waiting, selectedRows, setSelectedRows, searchEnabled,
  } = useNadacSearchContext();
  const { data, isLoading, isSuccess, isError, error, refetch } = useNadacSearchQuery({ load, searchEnabled });
  const view = useRefinedNadacSearch({ data, criteria, requested });
  const rowCount = useMemo(() => new Set(view.prices.map(price => price.ndc)).size, [view.prices]);
  const errors = splitSearchError(error);
  const shownRefusal = refusalInResults ? errors.refusal : undefined;
  const { draftUpdate, onDraftUpdated, incoming } = useNadacOffer({ search, lastAction, isError, refetch });

  const panel: NadacPanelInputs = {
    criteria, setCriteria, search, clearSearch, waiting,
    options: view.options, hidden: view.hidden,
    isLoading, isError, retry: () => void refetch(),
    draftUpdate, onDraftUpdated,
  };
  const results = useMemo((): NadacResultsInputs => ({
    view, data, load, isLoading, isSuccess, refusal: shownRefusal, rowCount,
    criteria, setCriteria, selectedRows, setSelectedRows, lastSearch,
  }), [view, data, load, isLoading, isSuccess, shownRefusal, rowCount, criteria, setCriteria, selectedRows, setSelectedRows, lastSearch]);
  const action: NadacStandaloneActionProps = { criteria, dates: requested?.dates, status: searchStatus(load, isSuccess) };

  const feedback: SearchFeedback = {
    ...errors, lastAction, load,
    // A handoff about to run replaces this search, so its result is no longer news.
    found: isSuccess && !incoming ? foundMessage(rowCount, view.hidden.total, NADAC_ROW_NOUN) : null,
  };

  return { panel, results, action, feedback };
}
