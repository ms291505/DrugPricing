import { useMemo } from "react";
import { useNadacSearchContext } from "../Context/nadacSearchContexts";
import type { ChartOrigin } from "../library/explorerItems";
import { nadacSearchLabel } from "../library/searchCriteria";
import { useNadacSearchQuery } from "./useNadacSearchQuery";

const EMPTY: never[] = [];

/**
 * What a chart made on a NADAC search tab comes from. `resultPrices` is the whole loaded result,
 * before it's clipped to the search's dates or filtered, so a new item can tell how much of it
 * the chart shows.
 */
export default function useNadacChartOrigin(): ChartOrigin {
  const { criteria } = useNadacSearchContext();
  const { data } = useNadacSearchQuery();
  const searchLabel = nadacSearchLabel(criteria);
  const resultPrices = data?.prices ?? EMPTY;

  return useMemo(
    () => ({ searchSource: "nadac", searchLabel, seriesKind: "ndc", resultPrices }),
    [searchLabel, resultPrices]);
}
