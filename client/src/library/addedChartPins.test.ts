import { describe, expect, it } from "vitest";
import { addedChartItem, addedChartItemTitle, addedChartPinState, pinChartsLabel } from "./addedChartPins";
import { FULL_WINDOW } from "./dates";
import type { ChartSource } from "./explorerItems";
import type { ChartPrice } from "./types";

const price = (ndc: string, pricingUnit: string, iso: string, nadacPerUnit = 1): ChartPrice =>
  ({ ndc, ndcDescription: `HUMIRA ${ndc}`, pricingUnit, nadacPerUnit, asOfDate: new Date(iso) });

describe("addedChartPinState", () => {
  const pins = { each: ["pin-each"], milliliter: ["pin-ml"] };

  it("counts every shown open card as unpinned before any pin", () => {
    expect(addedChartPinState(["each", "milliliter"], [], {}, new Set())).toEqual({ unpinned: ["each", "milliliter"], pinned: [] });
  });

  it("counts a card pinned while its pin is still pinned", () => {
    expect(addedChartPinState(["each", "milliliter"], [], pins, new Set(["pin-each", "pin-ml"])))
      .toEqual({ unpinned: [], pinned: ["each", "milliliter"] });
  });

  it("offers Pin again for a card whose pin was removed", () => {
    expect(addedChartPinState(["each", "milliliter"], [], pins, new Set(["pin-each"])))
      .toEqual({ unpinned: ["milliliter"], pinned: ["each"] });
  });

  it("leaves out closed cards and units with no shown prices", () => {
    expect(addedChartPinState(["each"], ["milliliter"], {}, new Set())).toEqual({ unpinned: ["each"], pinned: [] });
    expect(addedChartPinState(["milliliter"], ["milliliter"], pins, new Set(["pin-ml"]))).toEqual({ unpinned: [], pinned: [] });
  });

  it("keeps a card pinned twice pinned after one copy is removed", () => {
    const twice = { each: ["pin-each-1", "pin-each-2"] };
    expect(addedChartPinState(["each"], [], twice, new Set(["pin-each-1"]))).toEqual({ unpinned: [], pinned: ["each"] });
    expect(addedChartPinState(["each"], [], twice, new Set())).toEqual({ unpinned: ["each"], pinned: [] });
  });

  it("ignores another unit's pin", () => {
    expect(addedChartPinState(["each"], [], { milliliter: ["pin-ml"] }, new Set(["pin-ml"]))).toEqual({ unpinned: ["each"], pinned: [] });
  });
});

describe("pinChartsLabel", () => {
  it("names one, both, or the count", () => {
    expect(pinChartsLabel(1)).toBe("Pin");
    expect(pinChartsLabel(2)).toBe("Pin both charts");
    expect(pinChartsLabel(3)).toBe("Pin 3 charts");
  });
});

describe("addedChartItem", () => {
  const shown = [price("1", "each", "2026-03-04")];
  const loaded = [price("1", "each", "2026-01-07"), ...shown, price("2", "each", "2026-03-04"), price("1", "milliliter", "2026-03-04")];
  const source: ChartSource = {
    prices: shown,
    loadedPrices: () => loaded,
    origin: { searchLabel: "humira", seriesKind: "package", resultPrices: loaded },
    colors: new Map([["1", "#123456"]]),
    dateWindow: FULL_WINDOW,
  };

  it("keeps every loaded date of the card's series only, under the card's title", () => {
    const item = addedChartItem("line", shown, source);
    expect(item.defaultTitle).toBe(addedChartItemTitle("humira", shown));
    expect(item.series).toHaveLength(1);
    expect(item.series[0]).toMatchObject({ ndc: "1", unit: "each", color: "#123456" });
    expect(item.series[0].points).toHaveLength(2);
    expect(item.barValue).toBeUndefined();
  });

  it("keeps a bar chart's bar value", () => {
    expect(addedChartItem("bar", shown, source, "average").barValue).toBe("average");
    expect(addedChartItem("bar", shown, source).barValue).toBe("latest");
  });
});
