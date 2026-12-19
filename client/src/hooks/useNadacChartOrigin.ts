import { useMemo } from "react";
import type { ChartOrigin } from "../library/explorerItems";
import { nadacSearchLabel, type NadacCriteria } from "../library/searchCriteria";
import type { NadacSearchResult } from "../api/types";

const EMPTY: never[] = [];

/**
 * What a chart made from a NADAC search comes from. `resultPrices` is the whole loaded result,
 * before it's clipped to the search's dates or filtered, so a new item can tell how much of it
 * the chart shows.
 *
 * @param criteria - the search that `data` answers
 */
export default function useNadacChartOrigin(criteria: NadacCriteria, data: NadacSearchResult | undefined): ChartOrigin {
  const searchLabel = nadacSearchLabel(criteria);
  const resultPrices = data?.prices ?? EMPTY;

  return useMemo(
    () => ({ searchSource: "nadac", searchLabel, seriesKind: "ndc", resultPrices }),
    [searchLabel, resultPrices]);
}
