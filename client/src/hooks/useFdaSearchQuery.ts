import { useMemo } from "react";
import { getFdaSearchResults } from "../api/fdaEndpoints";
import type { FdaSearchContextType } from "../Context/fdaSearchContexts";
import { useQuery } from "@tanstack/react-query";
import { SEARCH_STALE_TIME } from "../library/constants";
import { FULL_WINDOW, toDateInput, type DateWindow } from "../library/dates";
import {
  fdaFilterOptions, fdaHiddenCounts, fdaShownDates, narrowToLabelers, refineFda, widenToAsOfDates,
  type FdaCriteria, type FdaListKey, type HiddenCounts,
} from "../library/searchCriteria";
import { searchQueryKey } from "../library/searchQueryKey";
import { fdaProductsToNadacPrices } from "../library/fdaDataToNadacPrices";
import type { FdaProductDetail, FdaProductSearchResult, FdaResultDetailLevel, NadacPrice } from "../library/types";

/**
 * One search's loaded FDA result: everything `load` asked for, before it's clipped or refined.
 * A page reads it through `useFdaSearchPage`, which keeps it with its search.
 */
export function useFdaSearchQuery({ load, searchEnabled }: Pick<FdaSearchContextType, "load" | "searchEnabled">) {
  return useQuery({
    queryKey: searchQueryKey("fda", load),
    // The signal aborts a search a new one replaces (React Query drops the old query).
    queryFn: ({ signal }) => {
      // The server keeps prices strictly inside the dates; widened, the result holds the as-of
      // dates the client snaps to (`refineFda`), as NADAC's server snaps them.
      const dates = widenToAsOfDates(load!.dates);
      return getFdaSearchResults({
        proprietaryName: load!.proprietaryName,
        nonProprietaryName: load!.nonProprietaryName,
        labelerCodes: load!.labelerCodes,
        // Sample packages and packages without prices always load: the page hides them by
        // default (`refineFda`), so ticking their Include boxes doesn't fetch.
        includeSamplePackages: true,
        includeResultsWNoPrices: true,
        priceAsOfDateStart: dates.start === null ? undefined : toDateInput(dates.start),
        priceAsOfDateEnd: dates.end === null ? undefined : toDateInput(dates.end),
      }, signal);
    },
    enabled: load !== null && searchEnabled,
    staleTime: SEARCH_STALE_TIME,
  });
}

const EMPTY_PRODUCTS: FdaProductDetail[] = [];

/** The FDA result as the page shows it, and what its filters need to say about it. */
export type FdaResultView = {
  /** `refineFda`'s products: what every consumer of the page's results reads. */
  products: FdaProductDetail[],
  /** The dates shown (`fdaShownDates`): the added charts' window, and new charts' dates. */
  dateWindow: DateWindow,
  /** The from-results lists' options (`fdaFilterOptions`). */
  options: Record<FdaListKey, string[]>,
  /** Rows at the table's detail level that the refine fields hide (`fdaHiddenCounts`). */
  hidden: HiddenCounts,
  /**
   * The refined result over every loaded date at a level, computed when called: what a new chart
   * takes its series' loaded dates from (`withLoadedDates`).
   */
  loadedPrices: (level: FdaResultDetailLevel) => NadacPrice[],
};

/**
 * The loaded FDA result as the page shows it (`refineFda`), with its dates, filter options and
 * hidden counts. `useFdaSearchPage` calls it once per page, with the response and the search it
 * answers, and passes it down. Chart provenance and colors read the loaded result
 * (`useFdaChartOrigin`).
 */
export function useRefinedFdaSearch({ data, criteria, requested, detailLevel }: {
  data: FdaProductSearchResult | undefined,
  criteria: FdaCriteria,
  requested: FdaSearchContextType["requested"],
  detailLevel: FdaResultDetailLevel,
}): FdaResultView {
  const dates = requested?.dates ?? FULL_WINDOW;
  // Everything but the hidden counts is the same at both detail levels. Keeping it, `products`
  // included, across a level switch keeps what reads its identity (price change scans and charts).
  const view = useMemo(() => {
    const result = data ?? { products: EMPTY_PRODUCTS };
    const refined = refineFda(result, criteria, dates);
    return {
      result, refined,
      products: refined.products,
      // Snapped over the products the picks narrow to, as `refineFda` snaps.
      dateWindow: fdaShownDates(narrowToLabelers(result, criteria.labelers), dates),
      options: fdaFilterOptions(result, criteria, dates),
      loadedPrices: (level: FdaResultDetailLevel) =>
        // Price activity judges packages over the shown dates, so this keeps the page's packages.
        fdaProductsToNadacPrices(refineFda(result, criteria, FULL_WINDOW, dates).products, level),
    };
  }, [data, criteria, dates]);
  return useMemo(() => {
    const { result, refined, ...shown } = view;
    return { ...shown, hidden: fdaHiddenCounts(result, refined, criteria, dates, detailLevel) };
  }, [view, criteria, dates, detailLevel]);
}
