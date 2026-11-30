import { useCallback, useState } from "react";
import type { BarValue, ChartType, SeriesKind } from "../library/explorerItems";

/**
 * A card that Line or Bar added: the rows it charts (their ids, a series' `ndc` at the table's
 * level), fixed when it was made. It draws those rows' shown prices, so it redraws with the dates
 * and filters.
 */
export type AddedChart = {
  id: string,
  chartType: ChartType,
  ndcs: string[],
  /** Each row's label when it was added, for the title while the dates or filters hide them all. */
  labels: string[],
  seriesKind: SeriesKind,
  /** Its rows' pricing units when it was added, so a unit the filters hide later still counts as open. */
  pricingUnits: string[],
  /** Pricing units whose card was closed while the chart's other cards stay. */
  closedUnits: string[],
  /**
   * Each pricing unit's card's pins: the pinned items' ids, from the card's Pin, Pin in the status
   * line, or Pin charts when you make them. The card is pinned while any of them still is
   * (`addedChartPinState`), so removing one copy of a card pinned twice leaves it pinned.
   */
  pins: Record<string, string[]>,
  /** Bar charts: each pricing unit's card's bar value, when it isn't the latest price. */
  barValues: Record<string, BarValue>,
  /** When it was made (`performance.now()`): its place among the page's cards (`madeCardsInOrder`). */
  order: number,
};

/** What the last Line or Bar press added, for the status line under the toolbar (`ResultsReport`). */
export type ChartReport = {
  message: string,
  chartId: string,
  /** When it was made (`performance.now()`), so the status line shows the newer of this and a scan's. */
  order: number,
};

export type AddedCharts = {
  /** Oldest first. */
  charts: AddedChart[],
  /** Adds a card and reports it, with the pins Pin charts when you make them made of it. */
  add: (chart: Omit<AddedChart, "id" | "closedUnits" | "pins" | "barValues" | "order">, message: string, pins?: Record<string, string>) => void,
  /** Removes the chart, or with `pricingUnit` only that unit's card. */
  close: (id: string, pricingUnit?: string) => void,
  /** Records new pins of the chart's cards, by pricing unit: each joins that card's pins. */
  recordPins: (id: string, pins: Record<string, string>) => void,
  /** Sets one pricing unit's card's bar value. */
  setBarValue: (id: string, pricingUnit: string, barValue: BarValue) => void,
  /** What the last add made; null until the first, and again once the charts reset. */
  report: ChartReport | null,
};

/**
 * The cards the results toolbar's Line and Bar added. Each press adds one, which keeps its rows
 * while the selection changes. A new search, Clear search or an FDA detail level change makes the
 * rows another result's, so the caller passes those as `resetKeys` and a change to any removes
 * every card and the report. The reset happens during render, as for scans, so the cards never
 * draw a frame for rows that are gone. Nothing here is saved. Each card's bar value lives here,
 * not in the card, so Pin in the status line pins what the card shows.
 */
export default function useAddedCharts(...resetKeys: unknown[]): AddedCharts {
  const [charts, setCharts] = useState<AddedChart[]>([]);
  const [report, setReport] = useState<ChartReport | null>(null);
  const [keys, setKeys] = useState(resetKeys);
  if (keys.length !== resetKeys.length || keys.some((key, index) => key !== resetKeys[index])) {
    setKeys(resetKeys);
    setCharts([]);
    setReport(null);
  }

  const add = useCallback((chart: Omit<AddedChart, "id" | "closedUnits" | "pins" | "barValues" | "order">, message: string,
    pins: Record<string, string> = {}) => {
    const id = crypto.randomUUID();
    const order = performance.now();
    const unitPins = Object.fromEntries(Object.entries(pins).map(([unit, itemId]) => [unit, [itemId]]));
    setCharts(prev => [...prev, { ...chart, id, closedUnits: [], pins: unitPins, barValues: {}, order }]);
    setReport({ message, chartId: id, order });
  }, []);
  const close = useCallback((id: string, pricingUnit?: string) => setCharts(prev => pricingUnit === undefined
    ? prev.filter(chart => chart.id !== id)
    : prev.map(chart => chart.id === id ? { ...chart, closedUnits: [...chart.closedUnits, pricingUnit] } : chart)), []);

  const recordPins = useCallback((id: string, pins: Record<string, string>) => setCharts(prev =>
    prev.map(chart => chart.id === id ? { ...chart, pins: withPins(chart.pins, pins) } : chart)), []);
  const setBarValue = useCallback((id: string, pricingUnit: string, barValue: BarValue) => setCharts(prev =>
    prev.map(chart => chart.id === id ? { ...chart, barValues: { ...chart.barValues, [pricingUnit]: barValue } } : chart)), []);

  return { charts, add, close, recordPins, setBarValue, report };
}

/** `pins` with each unit's new pin added to the ones it has. */
const withPins = (pins: Record<string, string[]>, added: Record<string, string>) => ({
  ...pins,
  ...Object.fromEntries(Object.entries(added).map(([unit, itemId]) => [unit, [...pins[unit] ?? [], itemId]])),
});
