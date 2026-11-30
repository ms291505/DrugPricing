import { chartTitle, seriesLabels } from "./chartTitles";
import { createChartItem, withLoadedDates, type BarValue, type ChartItem, type ChartSource, type ChartType } from "./explorerItems";
import type { ChartPrice } from "./types";

/**
 * A pinned copy of one pricing unit's card of an added chart (`AddedChartCard`): its title, its
 * shown prices with every loaded date of their series, and on a bar chart the card's bar value.
 * The card's own Pin, Pin in the status line (`ResultsReport`) and Line or Bar with Pin charts
 * when you make them on all pin a card this way, so the three make the same snapshot.
 */
export function addedChartItem(chartType: ChartType, unitPrices: ChartPrice[], source: ChartSource, barValue: BarValue = "latest"): ChartItem {
  const { loadedPrices, origin, dateWindow, colors } = source;
  return createChartItem({
    chartType,
    prices: withLoadedDates(unitPrices, loadedPrices()),
    defaultTitle: addedChartItemTitle(origin.searchLabel, unitPrices),
    origin,
    dateWindow,
    colors,
    barValue: chartType === "bar" ? barValue : undefined,
  });
}

/** The title of one pricing unit's card of an added chart, and of its pins. */
export const addedChartItemTitle = (searchLabel: string, unitPrices: ChartPrice[]) =>
  chartTitle(searchLabel, seriesLabels(unitPrices), unitPrices[0]?.pricingUnit);

/**
 * Which of an added chart's cards Pin in the status line acts on. A card counts while its pricing
 * unit is open and has shown prices (a card the dates or filters empty has nothing to pin), and
 * it is pinned while any pin made of it is still in the tab's pins: removing the last, from
 * Pinned, offers Pin again. `pins` maps a unit to its pins' ids.
 */
export function addedChartPinState(
  shownUnits: readonly string[],
  closedUnits: readonly string[],
  pins: Readonly<Record<string, readonly string[]>>,
  pinnedIds: ReadonlySet<string>,
): { unpinned: string[], pinned: string[] } {
  const open = shownUnits.filter(unit => !closedUnits.includes(unit));
  const isPinned = (unit: string) => (pins[unit] ?? []).some(id => pinnedIds.has(id));
  return { unpinned: open.filter(unit => !isPinned(unit)), pinned: open.filter(isPinned) };
}

/** Pin's label in the status line, for the cards it would pin: "Pin", "Pin both charts", "Pin 3 charts". */
export function pinChartsLabel(count: number): string {
  if (count === 1) return "Pin";
  if (count === 2) return "Pin both charts";
  return `Pin ${count} charts`;
}
