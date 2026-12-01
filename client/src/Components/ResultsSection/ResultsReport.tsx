import { useMemo, useState, type MouseEvent } from "react";
import { Box, Button, Typography } from "@mui/material";
import { visuallyHidden } from "@mui/utils";
import toast from "react-hot-toast";
import { usePinActions, usePinnedItems } from "../../Context/pinnedItemsContexts";
import { priceChangeListTitle } from "../../library/chartTitles";
import { addedChartItem, addedChartPinState, pinChartsLabel } from "../../library/addedChartPins";
import { selectedChartPrices } from "../../library/chartSeries";
import type { ChartSource } from "../../library/explorerItems";
import { splitByPricingUnit } from "../../library/prices";
import type { PriceChangeScans } from "../../hooks/usePriceChangeScans";
import type { AddedCharts } from "../../hooks/useAddedCharts";
import { fromKeyboard, nearestVisible } from "../ui/focus";

type Props = {
  /** The page's scans (`usePriceChangeScans`): the last report, and the cards still open. */
  scans: PriceChangeScans,
  /** The page's added charts (`useAddedCharts`): the last report, and the cards still open. */
  charts: AddedCharts,
  /** What the added charts draw (`ResultCards`' `chartSource`): Pin pins their cards from it. */
  chartSource: ChartSource,
  /** The results' narrow tier: Show is 44px tall. */
  compact: boolean,
};

/**
 * What the toolbar's last action made, under the results heading row: the newer of the last scan's
 * report and the last added chart's, with Show to go to its card while it's open. A new card
 * neither scrolls nor takes focus; Show does. Empty, the row takes no space.
 *
 * Show and Pin are one nowrap group, so they wrap to the next line together, never apart, and a
 * `·` separates them. An added chart's report also has Pin, which pins that chart's open cards that draw something
 * and aren't pinned, from the chart's own rows whatever is selected now ("Pin both charts" for
 * two pricing units). Once each is pinned, by Pin, the card's own Pin, or Pin charts when you
 * make them, it says Pinned; unpinning one offers Pin again for it. Pinned stays the same button,
 * marked `aria-disabled`, so focus stays where it was after Pin; a hidden "Pinned" shares its
 * label's grid cell so the button never changes width.
 *
 * A live region speaks only when its text changes, and a second scan at the same percent or a
 * second chart of the same rows repeats the message. So the visible line is hidden from screen
 * readers, and two always-mounted, visually hidden status regions take turns: each report goes
 * into the one that was empty, so it is announced every time.
 */
export default function ResultsReport({ scans, charts, chartSource, compact }: Props) {
  const scanReport = scans.report;
  const chartReport = charts.report;
  const chartIsNewer = chartReport !== null && (scanReport === null || chartReport.order > scanReport.order);
  const report = chartIsNewer ? chartReport : scanReport;
  // Which status region speaks the current report: it changes with every new report.
  const [slot, setSlot] = useState<{ order: number | undefined, index: 0 | 1 }>({ order: report?.order, index: 0 });
  if (slot.order !== report?.order) setSlot({ order: report?.order, index: slot.index === 0 ? 1 : 0 });

  // The reported chart while any of its cards is open.
  const chart = chartIsNewer ? charts.charts.find(c => c.id === chartReport.chartId) : undefined;
  const pinnedItems = usePinnedItems();
  const { addItems } = usePinActions();
  // Its open cards that draw something: one per pricing unit of its rows' shown prices, as `AddedChartCard` draws them.
  const shownGroups = useMemo(() => chart ? splitByPricingUnit(selectedChartPrices(chartSource.prices, new Set(chart.ndcs))) : [],
    [chart, chartSource.prices]);
  const pinState = useMemo(() => chart && addedChartPinState(shownGroups.map(group => group.pricingUnit), chart.closedUnits,
    chart.pins, new Set(pinnedItems.map(item => item.id))), [chart, shownGroups, pinnedItems]);

  // The card Show goes to, and its name for Show's label, while it's still open.
  const target = chartIsNewer
    ? chart && { selector: `[data-added-chart="${chart.id}"]`, name: `the added ${chart.chartType} chart` }
    : (() => {
      const scan = scanReport?.scanId ? scans.scans.find(s => s.id === scanReport.scanId) : undefined;
      return scan && { selector: `[data-price-change-list="${scan.id}"]`, name: priceChangeListTitle(scan.thresholdPercent) };
    })();

  // Show goes somewhere: it scrolls to the card for everyone and focuses its heading only from
  // the keyboard, so a tap leaves no ring.
  const show = (event: MouseEvent<HTMLElement>) => {
    if (!target) return;
    const card = nearestVisible(event.currentTarget, target.selector);
    if (!card) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The card's top, not its center: a long list is taller than the window, and centering it
    // would leave its heading above the top. `scroll-padding-top` keeps it clear of the app bar.
    card.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    if (fromKeyboard(event)) card.querySelector<HTMLElement>("[data-card-heading]")?.focus({ preventScroll: true });
  };

  // Pins only the cards not pinned yet, so pressing it again, or after a card's own Pin, adds no copies.
  const pin = () => {
    if (!chart || !pinState?.unpinned.length) return;
    const groups = shownGroups.filter(group => pinState.unpinned.includes(group.pricingUnit));
    const items = groups.map(group => addedChartItem(chart.chartType, group.nadacPrices, chartSource, chart.barValues[group.pricingUnit]));
    addItems(items);
    charts.recordPins(chart.id, Object.fromEntries(groups.map((group, index) => [group.pricingUnit, items[index].id])));
    toast.success(items.length === 1
      ? `Pinned "${items[0].defaultTitle}"`
      : `Pinned ${items.length} ${chart.chartType} charts, one per pricing unit (${groups.map(group => group.pricingUnit).join(", ")}).`);
  };
  const unpinnedCount = pinState?.unpinned.length ?? 0;
  const pinned = unpinnedCount === 0 && (pinState?.pinned.length ?? 0) > 0;
  const showPin = unpinnedCount > 0 || pinned;
  const pinName = target && (unpinnedCount === 1 ? `Pin ${target.name}` : `${pinChartsLabel(unpinnedCount)} of ${target.name}`);

  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 1, px: { xs: 1, md: 0 }, mt: report ? 1 : 0 }}>
      <Typography aria-hidden variant="body2" color="text.secondary">{report?.message}</Typography>
      <Box sx={visuallyHidden}>
        <span role="status">{slot.index === 0 ? report?.message : ""}</span>
        <span role="status">{slot.index === 1 ? report?.message : ""}</span>
      </Box>
      {target && (
        <Box sx={{ display: "inline-flex", flexWrap: "nowrap", alignItems: "center", ml: -ACTION_PX }}>
          <Button size="small" aria-label={`Show ${target.name}`} onClick={show} sx={actionSx(compact)}>Show</Button>
          {showPin && (
            <>
              <Typography aria-hidden component="span" variant="body2" color="text.secondary" sx={{ mx: 0.25 }}>·</Typography>
              <Button size="small" onClick={pinned ? undefined : pin} disableTouchRipple={pinned}
                aria-disabled={pinned || undefined} aria-label={pinned ? `Pinned ${target.name}` : pinName}
                sx={{ ...actionSx(compact), ...(pinned && pinnedSx) }}>
                {/* The label and a hidden "Pinned" share one grid cell, so the button keeps the wider width.
                    The label starts the cell, so a short "Pin" sits by the separator and the spare width trails it. */}
                <Box component="span" sx={{ display: "grid", justifyItems: "start" }}>
                  <Box component="span" sx={{ gridArea: "1 / 1" }}>{pinned ? "Pinned" : pinChartsLabel(unpinnedCount)}</Box>
                  <Box component="span" aria-hidden sx={{ gridArea: "1 / 1", visibility: "hidden" }}>Pinned</Box>
                </Box>
              </Button>
            </>
          )}
        </Box>
      )}
    </Box>
  );
}

/** Horizontal padding of Show and Pin (theme spacing units); the group's left margin cancels it so a wrapped Show lines up with the message. */
const ACTION_PX = 0.75;

/** Show and Pin are as wide as their labels, not MUI's 64px minimum; on the narrow tier they are 44px targets. */
const actionSx = (compact: boolean) => ({
  minWidth: compact ? 44 : 0,
  px: ACTION_PX,
  ...(compact && { minHeight: 44 }),
});

/** Pinned looks like a disabled button but keeps focus, which a disabled one would drop. */
const pinnedSx = {
  color: "text.disabled",
  cursor: "default",
  "&:hover": { backgroundColor: "transparent" },
} as const;
