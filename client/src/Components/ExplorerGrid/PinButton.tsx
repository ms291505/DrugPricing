import { IconButton, Tooltip } from "@mui/material";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import toast from "react-hot-toast";
import { usePinActions } from "../../Context/pinnedItemsContexts";
import {
  createChartItem, withLoadedDates, type ChartChangeSpan, type ChartItem, type ChartOrigin, type ChartType, type ExplorerItemSource,
} from "../../library/explorerItems";
import type { ChartPrice } from "../../library/types";
import type { DateWindow } from "../../library/dates";
import type { BarValue } from "../../library/explorerItems";

type Props = {
  title: string,
  /** The button's name for the chart, when the title alone doesn't tell it apart (`chartCardName`). */
  label?: string,
  /** Called after the pin was added, with the pinned copy. */
  onPinned?: (item: ChartItem) => void,
} & (ChartFields | {
  /** Makes the pinned copy, for a chart whose pins are all made one way (an added chart's card: `addedChartItem`). */
  makeItem: () => ChartItem,
});

/** The chart to pin, which `createChartItem` copies. */
type ChartFields = {
  makeItem?: never,
  chartType: ChartType,
  /** What the chart draws: the page's result as shown. */
  prices: ChartPrice[],
  /** The view's `loadedPrices` at this chart's level: the pin keeps every loaded date of its series. */
  loadedPrices: () => ChartPrice[],
  origin: ChartOrigin,
  dateWindow: DateWindow,
  changeSpan?: ChartChangeSpan,
  /** Line charts opened for one change: its date, which the pin keeps marked. */
  eventDate?: number,
  /** The page's series colors, kept with the pinned copy. */
  colors?: Map<string, string>,
  barValue?: BarValue,
  /** A pinned item's provenance, for a chart opened from it (`createChartItem`'s `source`). */
  source?: ExplorerItemSource,
}

/**
 * Pins a system (auto) chart: copies it into the tab's Pinned section as a frozen snapshot,
 * which then survives new searches and filter changes.
 */
export default function PinButton({ title, label = title, onPinned, ...chart }: Props) {
  const { addItems } = usePinActions();

  const handlePin = () => {
    const item = chart.makeItem ? chart.makeItem() : createChartItem({
      ...chart, prices: withLoadedDates(chart.prices, chart.loadedPrices()), defaultTitle: title,
    });
    addItems([item]);
    toast.success(`Pinned "${title}"`);
    onPinned?.(item);
  };

  return (
    <Tooltip title="Pin a copy to this tab">
      <IconButton size="small" onClick={handlePin} aria-label={`Pin ${label}`}>
        <PushPinOutlinedIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}
