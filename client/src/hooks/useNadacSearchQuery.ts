import { useMemo } from "react";
import { useNadacSearchContext } from "../Context/nadacSearchContexts";
import { useQuery } from "@tanstack/react-query";
import { getNadacSearchResults } from "../api/nadacEndpoints";
import { SEARCH_STALE_TIME } from "../library/constants";
import { FULL_WINDOW, type DateWindow } from "../library/dates";
import {
  nadacFilterOptions, nadacHiddenCounts, refineNadac, snapToAsOfDates,
  type HiddenCounts, type NadacExclusionKey,
} from "../library/searchCriteria";
import { searchQueryKey } from "../library/searchQueryKey";
import type { NadacPrice } from "../library/types";

const EMPTY: NadacPrice[] = [];

/** The NADAC result as the page shows it, and what its filters need to say about it. */
export type NadacResultView = {
  /** `refineNadac` of the loaded result: what every consumer of the page's results reads. */
  prices: NadacPrice[],
  /**
   * The dates shown: the search's, snapped to as-of dates. The added charts' window, and the
   * dates a new chart starts with.
   */
  dateWindow: DateWindow,
  /** The from-results lists' options (`nadacFilterOptions`). */
  options: Record<NadacExclusionKey, string[]>,
  /** NDCs the refine fields hide (`nadacHiddenCounts`). */
  hidden: HiddenCounts,
  /**
   * The refined result over every loaded date, computed when called: what a new chart takes its
   * series' loaded dates from (`withLoadedDates`).
   */
  loadedPrices: () => NadacPrice[],
};

/** The tab's loaded NADAC result: everything `load` asked for, before it's clipped or refined. */
export function useNadacSearchQuery() {
  const { load, searchEnabled } = useNadacSearchContext();
  return useQuery({
    queryKey: searchQueryKey("nadac", load),
    // The signal aborts a search a new one replaces (React Query drops the old query).
    queryFn: async ({ signal }) => getNadacSearchResults(load!, signal),
    enabled: load !== null && searchEnabled,
    staleTime: SEARCH_STALE_TIME,
  });
}

/**
 * The loaded NADAC result as the page shows it (`refineNadac`: clipped to the search's dates,
 * then filtered), with its dates, filter options and hidden counts. Call it once per page and
 * pass it down. Chart provenance and colors read the loaded result (`useNadacChartOrigin`).
 */
export function useRefinedNadacSearch(): NadacResultView {
  const { data } = useNadacSearchQuery();
  const { criteria, requested } = useNadacSearchContext();
  const dates = requested?.dates ?? FULL_WINDOW;
  const prices = data?.prices ?? EMPTY;
  return useMemo(() => {
    const refined = refineNadac(prices, criteria, dates);
    return {
      prices: refined,
      dateWindow: snapToAsOfDates(dates, prices),
      options: nadacFilterOptions(prices, criteria, dates),
      hidden: nadacHiddenCounts(prices, refined, criteria, dates),
      loadedPrices: () => refineNadac(prices, criteria, FULL_WINDOW),
    };
  }, [prices, criteria, dates]);
}
