import { useMemo } from "react";
import type { ChartSource } from "../library/explorerItems";
import type { NadacResultsInputs } from "./useNadacSearchPage";
import useNadacChartOrigin from "./useNadacChartOrigin";
import useSeriesColors from "./useSeriesColors";

/** What the NADAC page's charts draw from: its refined result, by package. */
export default function useNadacChartSource({ view, criteria, data }: Pick<NadacResultsInputs, "view" | "criteria" | "data">): ChartSource {
  const { prices, loadedPrices, dateWindow } = view;
  const origin = useNadacChartOrigin(criteria, data);
  // The added charts can draw any row of the refined result, so all of it is the visible set.
  const colors = useSeriesColors(origin.resultPrices, prices);
  return useMemo(() => ({ prices, loadedPrices, origin, colors, dateWindow }), [prices, loadedPrices, origin, colors, dateWindow]);
}
