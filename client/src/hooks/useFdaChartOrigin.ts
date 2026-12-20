import { fdaSearchLabel, type FdaCriteria } from "../library/searchCriteria";
import { useMemo } from "react";
import { fdaProductsToNadacPrices } from "../library/fdaDataToNadacPrices";
import type { FdaProductSearchResult, FdaResultDetailLevel } from "../library/types";
import type { ChartOrigin } from "../library/explorerItems";

const EMPTY: never[] = [];

/**
 * What a chart made from an FDA search comes from. `resultPrices` is the whole loaded result at
 * `level` before it's refined, so a new item can tell how much of it the chart shows.
 *
 * @param criteria - the search that `data` answers
 */
export default function useFdaChartOrigin(
  criteria: FdaCriteria, data: FdaProductSearchResult | undefined, level: FdaResultDetailLevel,
): ChartOrigin {
  const resultPrices = useMemo(
    () => data ? fdaProductsToNadacPrices(data.products, level) : EMPTY,
    [data, level]);

  const searchLabel = fdaSearchLabel(criteria);

  return useMemo(
    () => ({ searchSource: "fda", searchLabel, seriesKind: level, resultPrices }),
    [searchLabel, level, resultPrices]);
}
