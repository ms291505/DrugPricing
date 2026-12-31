import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_COLUMN_OVERRIDES, columnVisibilityModel, columnOverridesFromModel, RESULT_SELECTION_FIELD } from "./settings";
import { FULL_WINDOW } from "./dates";
import type { ChartItem, ExplorerItem } from "./explorerItems";
import { DEFAULT_FDA_DETAIL_LEVEL } from "./types";
import { createFdaCriteria, createNadacCriteria } from "./searchCriteria";

type Persist = typeof import("./persist");

/**
 * An in-memory localStorage whose stored keys are its own enumerable properties, like the real
 * one, so `Object.keys(localStorage)` (used by `pruneStoredState`) lists them.
 */
function memoryStorage(): Storage {
  const store: Record<string, string> = {};
  Object.defineProperties(store, {
    getItem: { value: (key: string) => Object.hasOwn(store, key) ? store[key] : null },
    setItem: { value: (key: string, value: string) => { store[key] = String(value); } },
    removeItem: { value: (key: string) => { delete store[key]; } },
  });
  return store as unknown as Storage;
}

/** A storage that reads and deletes like `storage` but throws on every write, like a full one. */
const failingWrites = (storage: Storage): Storage => ({
  ...storage,
  getItem: storage.getItem.bind(storage),
  removeItem: storage.removeItem.bind(storage),
  setItem: () => { throw new Error("quota"); },
});

// `persist.ts` keeps module state (what this window wrote, read-only after a conflict, whether
// it has migrated), so each test gets a fresh copy of the module and of storage.
let persist: Persist;

/** Loads the module afresh, as a new page load would, over the given storage. */
async function loadPage(local: Storage, session: Storage) {
  vi.unstubAllGlobals();
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.resetModules();
  persist = await import("./persist");
  // Only after the import: react-hot-toast assumes a browser when it sees `window`. The watcher
  // needs nothing but its event methods.
  vi.stubGlobal("window", new EventTarget());
}

beforeEach(() => loadPage(memoryStorage(), memoryStorage()));

/** Asserts a load found state, so a failing load reads as "was null" rather than a missing field. */
function loaded<T>(state: T | null): T {
  expect(state).not.toBeNull();
  return state as T;
}

const asChart = (item: ExplorerItem): ChartItem => {
  if (item.kind !== "chart") throw new Error(`Expected a chart, got ${item.kind}`);
  return item;
};

/** Writes a tab's raw payload, for data the app itself would never save. */
const saveRaw = (tabId: string, data: unknown) =>
  localStorage.setItem(persist.tabKey(tabId), JSON.stringify({ version: persist.VERSION, data }));

const fdaCriteria = { ...createFdaCriteria(), proprietaryName: "eliquis" };
const nadacCriteria = { ...createNadacCriteria(), ndcDescription: "eliquis" };

// Search state as tabs saved it before search criteria existed.
const legacyFdaSearch = { proprietaryName: "eliquis", includeSamplePackages: true, includeResultsWNoPrices: false };
const legacyNadacSearch = { ndcDescription: "eliquis", ndc: "", minDate: "2025-10-07", maxDate: "2026-10-07" };

// A pinned chart as saved before charts had dates.
const oldItem = {
  kind: "chart", id: "i1", defaultTitle: "Line chart: 1 product", createdAt: 1, layout: { width: "half" },
  chartType: "line",
  series: [{ ndc: "A", label: "Drug A", unit: "each", points: [[1, 2]] }],
  source: { searchLabel: "humira", seriesKind: "product", seriesCount: 1, resultSeriesCount: 1, filtered: false },
};

describe("loading saved tab state", () => {
  it("reports a failed initial tab save so callers can avoid opening an empty search", async () => {
    const toast = (await import("react-hot-toast")).default;
    const error = vi.spyOn(toast, "error").mockImplementation(() => "toast");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("localStorage", { setItem: () => { throw new Error("Full"); } });
    expect(persist.saveTabState("copy", { type: "fda", criteria: fdaCriteria,
      detailLevel: "package", pinnedItems: [] })).toBe(false);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
    warn.mockRestore();
  });

  it("round-trips what saveTabState wrote", () => {
    const state = {
      type: "nadac" as const,
      criteria: {
        ...nadacCriteria, includeOtc: true, brandGeneric: "generic" as const,
        excludedNdcDescriptions: ["ELIQUIS 5 MG TABLET"], excludedUnits: ["each"],
      },
      pinnedItems: [
        {
          ...oldItem, dateWindow: { start: 100, end: null },
          changeSpan: { start: 1, end: 2, label: "-43.0%", direction: "drop" },
          series: [{ ...oldItem.series[0], color: "#56B4E9", packageNdcs: ["PKG1"] }],
          showPriceChanges: false,
          matchScale: true,
        },
        { ...oldItem, id: "partial-package-identities", dateWindow: FULL_WINDOW, series: [{
          ...oldItem.series[0], points: [[1, 2], [2, 3]], packageNdcs: ["PKG1", null],
        }] },
        { ...oldItem, id: "bar", chartType: "bar", dateWindow: FULL_WINDOW, barValue: "average" },
        // From "Chart this change": the full shown dates, with the change marked.
        { ...oldItem, id: "event", dateWindow: { start: 0, end: 500 }, eventDate: 300 },
      ],
    } as Parameters<Persist["saveTabState"]>[1];
    persist.saveTabState("t1", state);
    expect(loaded(persist.loadNadacTabState("t1"))).toEqual(state);
  });

  it("shows charts saved before chart dates existed over all dates", () => {
    saveRaw("t1", { type: "fda", criteria: createFdaCriteria(), pinnedItems: [oldItem] });
    const state = loaded(persist.loadFdaTabState("t1"));
    expect(state.pinnedItems).toEqual([{ ...oldItem, dateWindow: FULL_WINDOW }]);
    expect(asChart(state.pinnedItems[0]).matchScale).toBeUndefined();
  });

  it("drops the retired collapsed field and keeps each pin's chart settings", () => {
    const settings = { chartType: "bar", barValue: "average", matchScale: true, showPriceChanges: false, title: "Mine" };
    const listPin = {
      kind: "price-change-list", id: "list", defaultTitle: "Metformin: price changes of 7.5% or more", createdAt: 1,
      layout: { width: "full" }, thresholdPercent: 7.5, dateWindow: { start: 1, end: 3 },
      histories: [{ ...oldItem.series[0], points: [[1, 10], [2, 8]] }], source: oldItem.source,
    };
    saveRaw("collapsed", {
      type: "nadac", criteria: nadacCriteria, pinnedItems: [
        { ...oldItem, ...settings, id: "collapsed", collapsed: true, dateWindow: { start: 1, end: 2 } },
        { ...oldItem, id: "expanded", collapsed: false },
        { ...listPin, collapsed: true },
        { ...oldItem, id: "odd", collapsed: "yes" },
      ],
    });
    const items = loaded(persist.loadNadacTabState("collapsed")).pinnedItems;
    expect(items).toEqual([
      { ...oldItem, ...settings, id: "collapsed", dateWindow: { start: 1, end: 2 } },
      { ...oldItem, id: "expanded", dateWindow: FULL_WINDOW },
      listPin,
      { ...oldItem, id: "odd", dateWindow: FULL_WINDOW },
    ]);
    expect(items.every(item => !("collapsed" in item))).toBe(true);
  });

  it("round-trips partial package identities without discarding the pin", () => {
    const partialPin = {
      ...oldItem,
      series: [{ ...oldItem.series[0], points: [[1, 2], [2, 3]], packageNdcs: ["PKG1", null] }],
    } as Parameters<Persist["saveTabState"]>[1]["pinnedItems"][number];
    persist.saveTabState("partial", { type: "fda", criteria: createFdaCriteria(), detailLevel: "package", pinnedItems: [partialPin] });
    const restored = loaded(persist.loadFdaTabState("partial")).pinnedItems[0];
    expect(asChart(restored).series[0].packageNdcs).toEqual(["PKG1", null]);
  });

  it("restores explicit search sources and drops only an invalid source field", () => {
    saveRaw("search-source", {
      type: "fda", criteria: createFdaCriteria(), detailLevel: "package",
      pinnedItems: [
        { ...oldItem, id: "known", source: { ...oldItem.source, searchSource: "fda" } },
        { ...oldItem, id: "unknown", source: { ...oldItem.source, searchSource: "legacy-fda" } },
        { ...oldItem, id: "missing" },
      ],
    });
    const items = loaded(persist.loadFdaTabState("search-source")).pinnedItems;
    expect(items.map(item => item.id)).toEqual(["known", "unknown", "missing"]);
    expect(items[0].source.searchSource).toBe("fda");
    expect(items[1].source.searchSource).toBeUndefined();
    expect(items[1].source.searchLabel).toBe("humira");
    expect(items[2].source.searchSource).toBeUndefined();
  });

  describe("pinned price change lists", () => {
    const list = {
      kind: "price-change-list", id: "list", defaultTitle: "Metformin: price changes of 7.5% or more", createdAt: 1,
      layout: { width: "half" }, thresholdPercent: 7.5, dateWindow: { start: 1, end: 3 },
      histories: [{ ndc: "A", label: "Drug A", unit: "each", points: [[1, 10], [2, 8]], color: "#123456" }],
      source: { searchSource: "nadac", searchLabel: "metformin", seriesKind: "ndc", seriesCount: 1, resultSeriesCount: 4, filtered: false },
    };

    it("round-trips a list", () => {
      const state = { type: "nadac", criteria: nadacCriteria, pinnedItems: [list] } as Parameters<Persist["saveTabState"]>[1];
      persist.saveTabState("lists", state);
      expect(loaded(persist.loadNadacTabState("lists")).pinnedItems).toEqual([list]);
    });

    it("drops an invalid list and keeps the pins beside it", () => {
      const bad = [
        { ...list, id: "low", thresholdPercent: 4 },
        { ...list, id: "decimals", thresholdPercent: 7.55 },
        { ...list, id: "empty", histories: [] },
        { ...list, id: "point", histories: [{ ...list.histories[0], points: [[1, "8"]] }] },
        { ...list, id: "dates", dateWindow: undefined },
      ];
      saveRaw("bad-lists", { type: "nadac", criteria: nadacCriteria, pinnedItems: [...bad, oldItem, list] });
      expect(loaded(persist.loadNadacTabState("bad-lists")).pinnedItems.map(item => item.id)).toEqual(["i1", "list"]);
    });

    it("loads a list without a search source with it unknown, and drops an invalid one", () => {
      const { searchSource: _, ...noSource } = list.source;
      saveRaw("list-source", { type: "nadac", criteria: nadacCriteria, pinnedItems: [
        { ...list, id: "missing", source: noSource },
        { ...list, id: "invalid", source: { ...list.source, searchSource: "legacy" } },
      ] });
      const items = loaded(persist.loadNadacTabState("list-source")).pinnedItems;
      expect(items.map(item => [item.id, item.source.searchSource])).toEqual([["missing", undefined], ["invalid", undefined]]);
    });
  });

  it("defaults a missing or invalid detail level to packages and keeps a saved one", () => {
    saveRaw("t1", { type: "fda", criteria: createFdaCriteria(), pinnedItems: [] });
    saveRaw("t2", { type: "fda", criteria: createFdaCriteria(), detailLevel: "bogus", pinnedItems: [] });
    saveRaw("t3", { type: "fda", criteria: createFdaCriteria(), detailLevel: "product", pinnedItems: [] });
    persist.saveTabState("t4", { type: "fda", criteria: createFdaCriteria(), detailLevel: "product", pinnedItems: [] });
    expect(DEFAULT_FDA_DETAIL_LEVEL).toBe("package");
    expect(loaded(persist.loadFdaTabState("t1")).detailLevel).toBe("package");
    expect(loaded(persist.loadFdaTabState("t2")).detailLevel).toBe("package");
    expect(loaded(persist.loadFdaTabState("t3")).detailLevel).toBe("product");
    expect(loaded(persist.loadFdaTabState("t4")).detailLevel).toBe("product");
  });

  it("drops only the malformed items and fields", () => {
    saveRaw("t2", {
      type: "fda", criteria: createFdaCriteria(),
      pinnedItems: [
        { ...oldItem, id: "bad-window", dateWindow: { start: "2025-01-01", end: null } },
        { ...oldItem, id: "bad-span", changeSpan: { start: 1 } },
        { ...oldItem, id: "bad-bar-value", chartType: "bar", barValue: "median" },
        { ...oldItem, id: "bad-color", series: [{ ...oldItem.series[0], color: 3 }] },
        { ...oldItem, id: "bad-match", matchScale: "yes" },
        { ...oldItem, id: "bad-events", showPriceChanges: "yes" },
        { ...oldItem, id: "bad-event-date", eventDate: "2026-01-14" },
        { ...oldItem, id: "bad-package-points", series: [{ ...oldItem.series[0], packageNdcs: [] }] },
        { ...oldItem, id: "good" },
      ],
    });
    const state = loaded(persist.loadFdaTabState("t2"));
    expect(state.pinnedItems.map(item => item.id)).toEqual(["good"]);
  });

  it("reads each criteria field on its own, falling back to its default", () => {
    saveRaw("t1", {
      type: "fda",
      criteria: { ...fdaCriteria, includeOtc: "yes", dates: { kind: "recent", months: 0 }, excludedRoutes: ["ORAL"], excludedLabelers: [3] },
    });
    expect(loaded(persist.loadFdaTabState("t1")).criteria).toEqual({ ...fdaCriteria, excludedRoutes: ["ORAL"] });

    saveRaw("t2", { type: "nadac", criteria: { ...nadacCriteria, brandGeneric: "branded", ndc: 5 } });
    expect(loaded(persist.loadNadacTabState("t2")).criteria).toEqual(nadacCriteria);
  });

  it("reads strength and price activity exclusions, keeping only known activity categories", () => {
    saveRaw("t3", {
      type: "fda",
      criteria: { ...fdaCriteria, excludedStrengths: ["500 mg/1", "Not listed"], excludedActivities: ["stable", "sideways", 4, "rose"] },
    });
    expect(loaded(persist.loadFdaTabState("t3")).criteria).toEqual({
      ...fdaCriteria, excludedStrengths: ["500 mg/1", "Not listed"], excludedActivities: ["stable", "rose"],
    });

    // Saved before these fields existed, or malformed.
    const { excludedStrengths: _s, excludedActivities: _a, ...older } = fdaCriteria;
    saveRaw("t4", { type: "fda", criteria: older });
    expect(loaded(persist.loadFdaTabState("t4")).criteria).toEqual(fdaCriteria);
    saveRaw("t5", { type: "fda", criteria: { ...fdaCriteria, excludedStrengths: "500", excludedActivities: "rose" } });
    expect(loaded(persist.loadFdaTabState("t5")).criteria).toEqual(fdaCriteria);

    // Price activity is a fixed refine field, kept without a search like the Include boxes.
    saveRaw("t6", { type: "fda", criteria: { ...createFdaCriteria(), excludedActivities: ["stable"], excludedStrengths: ["5 mg"] } });
    expect(loaded(persist.loadFdaTabState("t6")).criteria).toMatchObject({ excludedActivities: ["stable"], excludedStrengths: [] });
  });

  it("keeps labeler picks on a tab without a name, which doesn't search, and drops malformed picks", () => {
    const pfizer = { name: "Pfizer Laboratories Div Pfizer Inc", codes: ["0013", "0025"] };
    saveRaw("lab", {
      type: "fda",
      criteria: {
        ...createFdaCriteria(), excludedRoutes: ["ORAL"],
        labelers: [pfizer, { name: "No codes", codes: [] }, { name: "Letters", codes: ["13a"] }, { codes: ["0008"] }, "Teva"],
      },
    });
    // Exclusions go with a search, and picks alone aren't one.
    expect(loaded(persist.loadFdaTabState("lab")).criteria).toEqual({ ...createFdaCriteria(), labelers: [pfizer] });
    saveRaw("lab2", { type: "fda", criteria: { ...fdaCriteria, labelers: "Pfizer" } });
    expect(loaded(persist.loadFdaTabState("lab2")).criteria.labelers).toEqual([]);
  });

  it("keeps labeler picks in order while their codes fit the limit", () => {
    const pick = (name: string, from: number, count: number) =>
      ({ name, codes: Array.from({ length: count }, (_, i) => String(10000 + from + i)) });
    // 60 + 50 codes pass 100; the third pick shares the first's codes, so it adds none.
    const picks = [pick("A", 0, 60), pick("B", 60, 50), pick("C", 0, 30), pick("D", 200, 10)];
    expect(persist.readLabelers(picks).map(choice => choice.name)).toEqual(["A", "C", "D"]);
  });

  it("restores generic-only searches and their exclusions", () => {
    const criteria = { ...createFdaCriteria(), nonProprietaryName: "atorvastatin", excludedRoutes: ["ORAL"] };
    saveRaw("generic", { type: "fda", criteria });
    expect(loaded(persist.loadFdaTabState("generic")).criteria).toEqual(criteria);
  });

  it("defaults a missing or malformed generic name without losing an older brand search", () => {
    for (const value of [undefined, 42]) {
      saveRaw("brand", { type: "fda", criteria: { ...fdaCriteria, nonProprietaryName: value, excludedRoutes: ["ORAL"] } });
      expect(loaded(persist.loadFdaTabState("brand")).criteria).toEqual({ ...fdaCriteria, excludedRoutes: ["ORAL"] });
    }
  });

  it("keeps exclusion lists only alongside a term", () => {
    saveRaw("fda", { type: "fda", criteria: { ...createFdaCriteria(), excludedRoutes: ["ORAL"] } });
    expect(loaded(persist.loadFdaTabState("fda")).criteria.excludedRoutes).toEqual([]);

    saveRaw("nadac", { type: "nadac", criteria: { ...createNadacCriteria(), excludedNdcDescriptions: ["X"], includeOtc: true } });
    expect(loaded(persist.loadNadacTabState("nadac")).criteria).toMatchObject({ excludedNdcDescriptions: [], includeOtc: true });

    // A blank term isn't one.
    saveRaw("fda-blank", { type: "fda", criteria: { ...createFdaCriteria(), proprietaryName: "  ", excludedRoutes: ["ORAL"] } });
    expect(loaded(persist.loadFdaTabState("fda-blank")).criteria.excludedRoutes).toEqual([]);
  });

  // The read runs before app-init answers, so it can't know the minimums or the generic words.
  it.each(["tablet", "eli"])("keeps exclusions for a term the rules would refuse (%s)", term => {
    saveRaw("fda", { type: "fda", criteria: { ...createFdaCriteria(), proprietaryName: term, excludedRoutes: ["ORAL"] } });
    expect(loaded(persist.loadFdaTabState("fda")).criteria).toMatchObject({ proprietaryName: term, excludedRoutes: ["ORAL"] });

    saveRaw("nadac", { type: "nadac", criteria: { ...createNadacCriteria(), ndcDescription: term, excludedNdcDescriptions: ["X"] } });
    expect(loaded(persist.loadNadacTabState("nadac")).criteria)
      .toMatchObject({ ndcDescription: term, excludedNdcDescriptions: ["X"] });

    saveRaw("nadac-ndc", { type: "nadac", criteria: { ...createNadacCriteria(), ndc: "123", excludedUnits: ["each"] } });
    expect(loaded(persist.loadNadacTabState("nadac-ndc")).criteria).toMatchObject({ ndc: "123", excludedUnits: ["each"] });
  });

  it("reads tabs saved before search criteria into criteria, with OTC hidden", () => {
    saveRaw("fda", {
      type: "fda",
      searchParams: legacyFdaSearch,
      resultFilter: {
        excludedProductNdcs: ["1-1"], excludedDosageForms: ["TABLET"], excludedRoutes: [], excludedLabelers: ["L"],
        excludeOtc: false, excludeSamplePackages: false,
      },
      chartDates: { kind: "recent", months: 6 },
    });
    expect(loaded(persist.loadFdaTabState("fda")).criteria).toEqual({
      ...createFdaCriteria(),
      proprietaryName: "eliquis",
      dates: { kind: "recent", months: 6 },
      includeSamplePackages: true,
      excludedProductNdcs: ["1-1"], excludedDosageForms: ["TABLET"], excludedLabelers: ["L"],
    });

    saveRaw("nadac", { type: "nadac", searchParams: legacyNadacSearch, excludedNdcDescriptions: ["X"] });
    expect(loaded(persist.loadNadacTabState("nadac")).criteria).toEqual({
      ...createNadacCriteria(),
      ndcDescription: "eliquis",
      dates: { kind: "window", dateWindow: { start: Date.parse("2025-10-07"), end: Date.parse("2026-10-07") } },
      excludedNdcDescriptions: ["X"],
    });

    // A tab that never searched: defaults, and no stray filter.
    saveRaw("blank", { type: "nadac", searchParams: null, excludedNdcDescriptions: ["X"] });
    expect(loaded(persist.loadNadacTabState("blank")).criteria).toEqual(createNadacCriteria());
  });

  it("ignores state of another tab type or another version", () => {
    saveRaw("t3", { type: "nadac", criteria: createNadacCriteria() });
    expect(persist.loadFdaTabState("t3")).toBeNull();
    localStorage.setItem(persist.tabKey("t4"), JSON.stringify({ version: persist.VERSION + 1, data: { type: "fda" } }));
    expect(persist.loadFdaTabState("t4")).toBeNull();
  });
});

describe("pruneStoredState", () => {
  it("deletes orphan tabs and other versions' keys, and nothing else", () => {
    const current = `drugpricing.v${persist.VERSION}`;
    const keys = [
      `${current}.workspace`,
      persist.tabKey("kept"),
      persist.tabKey("orphan"),
      "drugpricing.v0.workspace",
      // Shares the current prefix's first characters: must not pass for the current version.
      `${current}0.tab.kept`,
      "some-other-app.key",
    ];
    keys.forEach(key => localStorage.setItem(key, "{}"));

    persist.pruneStoredState(["kept"]);

    expect(Object.keys(localStorage).sort()).toEqual([
      `${current}.workspace`,
      persist.tabKey("kept"),
      "some-other-app.key",
    ].sort());
  });
});

const storageEvent = (key: string | null, newValue: string | null) =>
  Object.assign(new Event("storage"), { storageArea: localStorage, key, newValue });

describe("watchOtherWindows", () => {
  const fdaTab = (criteria: typeof fdaCriteria) => ({
    type: "fda" as const, criteria, detailLevel: "product" as const,
    pinnedItems: [],
  });

  it("ignores another window re-saving what this window wrote", () => {
    const onConflict = vi.fn();
    persist.watchOtherWindows(onConflict);
    persist.saveTabState("t1", fdaTab(createFdaCriteria()));
    window.dispatchEvent(storageEvent(persist.tabKey("t1"), localStorage.getItem(persist.tabKey("t1"))));
    expect(onConflict).not.toHaveBeenCalled();
  });

  it("ignores keys that aren't this version's", () => {
    const onConflict = vi.fn();
    persist.watchOtherWindows(onConflict);
    window.dispatchEvent(storageEvent("some-other-app.key", "x"));
    window.dispatchEvent(storageEvent("drugpricing.v0.workspace", "x"));
    expect(onConflict).not.toHaveBeenCalled();
  });

  it("stops writing and deleting after another window changes stored data", () => {
    const onConflict = vi.fn();
    persist.watchOtherWindows(onConflict);
    persist.saveTabState("t1", fdaTab(createFdaCriteria()));
    const before = localStorage.getItem(persist.tabKey("t1"));

    window.dispatchEvent(storageEvent(persist.tabKey("t2"), "written elsewhere"));
    window.dispatchEvent(storageEvent(persist.tabKey("t3"), "written elsewhere"));
    expect(onConflict).toHaveBeenCalledTimes(1);

    expect(persist.isStorageReadOnly()).toBe(true);
    expect(persist.saveTabState("t1", fdaTab(fdaCriteria))).toBe(false);
    persist.removeTabState("t1");
    expect(localStorage.getItem(persist.tabKey("t1"))).toBe(before);
  });

  it("follows another window's settings instead of going read-only", () => {
    const onConflict = vi.fn();
    const onSettings = vi.fn();
    persist.watchOtherWindows(onConflict);
    persist.watchSettings(onSettings);

    // What the other window's saveSettings would write.
    const settingsKey = `drugpricing.v${persist.VERSION}.settings`;
    const value = JSON.stringify({ version: persist.VERSION, data: { barStyle: "bar" } });
    localStorage.setItem(settingsKey, value);
    window.dispatchEvent(storageEvent(settingsKey, value));

    expect(onConflict).not.toHaveBeenCalled();
    expect(onSettings).toHaveBeenCalledWith({ barStyle: "bar", colorMode: "dark", autoPinCharts: false, columnOverrides: DEFAULT_COLUMN_OVERRIDES });
    persist.saveTabState("t1", fdaTab(createFdaCriteria()));
    expect(localStorage.getItem(persist.tabKey("t1"))).not.toBeNull();
  });
});

describe("settings", () => {
  it("defaults when nothing or something unreadable is saved", () => {
    expect(persist.loadSettings()).toEqual({ barStyle: "dot", colorMode: "dark", autoPinCharts: false, columnOverrides: DEFAULT_COLUMN_OVERRIDES });
    localStorage.setItem(`drugpricing.v${persist.VERSION}.settings`, JSON.stringify({ version: persist.VERSION, data: { barStyle: "pie", colorMode: "sepia" } }));
    expect(persist.loadSettings()).toEqual({ barStyle: "dot", colorMode: "dark", autoPinCharts: false, columnOverrides: DEFAULT_COLUMN_OVERRIDES });
  });

  it("reads a missing or bad autoPinCharts as off without discarding the rest", () => {
    const key = `drugpricing.v${persist.VERSION}.settings`;
    localStorage.setItem(key, JSON.stringify({ version: persist.VERSION, data: { colorMode: "light" } }));
    expect(persist.loadSettings().autoPinCharts).toBe(false);
    localStorage.setItem(key, JSON.stringify({ version: persist.VERSION, data: { colorMode: "light", autoPinCharts: "yes" } }));
    expect(persist.loadSettings()).toMatchObject({ colorMode: "light", autoPinCharts: false });
  });

  it("round-trips what saveSettings wrote", () => {
    persist.saveSettings({ barStyle: "bar", colorMode: "light", autoPinCharts: true, columnOverrides: DEFAULT_COLUMN_OVERRIDES });
    expect(persist.loadSettings()).toEqual({ barStyle: "bar", colorMode: "light", autoPinCharts: true, columnOverrides: DEFAULT_COLUMN_OVERRIDES });
  });

  it("round-trips independent column choices and follows another window", () => {
    const columnOverrides = { fdaProduct: { proprietaryName: false }, fdaPackage: {}, nadac: { ndcDescription: false, minPrice: true } };
    const settings = { barStyle: "dot" as const, colorMode: "light" as const, autoPinCharts: false, columnOverrides };
    const onSettings = vi.fn();
    const onConflict = vi.fn();
    persist.watchSettings(onSettings);
    persist.watchOtherWindows(onConflict);
    const key = `drugpricing.v${persist.VERSION}.settings`;
    const value = JSON.stringify({ version: persist.VERSION, data: settings });
    localStorage.setItem(key, value);
    window.dispatchEvent(storageEvent(key, value));
    expect(onSettings).toHaveBeenCalledWith(settings);
    expect(onConflict).not.toHaveBeenCalled();
    persist.saveSettings(settings);
    persist.pruneStoredState([]);
    expect(persist.loadSettings()).toEqual(settings);
  });

  it("validates column overrides independently without discarding valid settings", () => {
    const key = `drugpricing.v${persist.VERSION}.settings`;
    localStorage.setItem(key, JSON.stringify({ version: persist.VERSION, data: {
      colorMode: "light", columnOverrides: { fdaProduct: { latestPrice: false, minPrice: true, maxPrice: 42, routeName: null, [RESULT_SELECTION_FIELD]: false }, fdaPackage: "bad", nadac: [] },
    } }));
    expect(persist.loadSettings()).toEqual({ barStyle: "dot", colorMode: "light", autoPinCharts: false, columnOverrides: {
      fdaProduct: { latestPrice: false, minPrice: true }, fdaPackage: {}, nadac: {},
    } });
  });

  it("keeps an untouched browser on current column defaults across saves", () => {
    // Match SettingsProvider's initial load and automatic mount-time save.
    persist.saveSettings(persist.loadSettings());
    const before = columnVisibilityModel(["minPrice", "maxPrice"], persist.loadSettings().columnOverrides.nadac);
    expect(before).toEqual({ minPrice: false, maxPrice: false });
    // A later release shows Min Price by default and hides Description instead.
    const after = columnVisibilityModel(["maxPrice", "ndcDescription"], persist.loadSettings().columnOverrides.nadac);
    expect(after.minPrice).toBeUndefined();
    expect(after.ndcDescription).toBe(false);
    expect(persist.loadSettings().columnOverrides).toEqual(DEFAULT_COLUMN_OVERRIDES);
  });

  it("keeps new optional columns hidden after custom choices were saved", () => {
    const defaults = ["minPrice", "maxPrice"];
    const settings = persist.loadSettings();
    settings.columnOverrides.nadac = columnOverridesFromModel(defaults, { minPrice: true, maxPrice: false, ndcDescription: false });
    persist.saveSettings(settings);
    const saved = persist.loadSettings().columnOverrides.nadac;
    expect(saved).toEqual({ minPrice: true, ndcDescription: false });
    const model = columnVisibilityModel([...defaults, "newOptionalColumn"], saved);
    expect(model.newOptionalColumn).toBe(false);
    expect(model.minPrice).toBe(true);
    expect(model.ndcDescription).toBe(false);
    // A new default-visible column remains visible (absent means visible to MUI).
    expect(model.priceActivity).toBeUndefined();
    // Reset clears choices, so all columns follow the current defaults again.
    persist.saveSettings({ ...settings, columnOverrides: { ...settings.columnOverrides, nadac: {} } });
    expect(columnVisibilityModel(defaults, persist.loadSettings().columnOverrides.nadac))
      .toEqual({ minPrice: false, maxPrice: false });
  });

  it("survives pruning, which only removes tab state and old versions", () => {
    persist.saveSettings({ barStyle: "bar", colorMode: "light", autoPinCharts: false, columnOverrides: DEFAULT_COLUMN_OVERRIDES });
    persist.pruneStoredState([]);
    expect(persist.loadSettings()).toEqual({ barStyle: "bar", colorMode: "light", autoPinCharts: false, columnOverrides: DEFAULT_COLUMN_OVERRIDES });
  });
});

describe("last search source", () => {
  const key = "drugpricing.v1.last-search-source";

  it("starts without a source and retains either source through pruning", () => {
    expect(persist.loadLastSearchSource()).toBeNull();
    for (const source of ["fda", "nadac"] as const) {
      persist.saveLastSearchSource(source);
      persist.pruneStoredState([]);
      expect(persist.loadLastSearchSource()).toBe(source);
    }
  });

  it.each([
    "not JSON",
    JSON.stringify({ version: 0, data: "fda" }),
    JSON.stringify({ version: 1, data: "other" }),
    JSON.stringify({ version: 1, data: {} }),
  ])("ignores invalid stored sources: %s", raw => {
    localStorage.setItem(key, raw);
    expect(persist.loadLastSearchSource()).toBeNull();
  });

  it("allows another window to remember a source without making workspace writes read-only", () => {
    const onConflict = vi.fn();
    persist.watchOtherWindows(onConflict);
    const value = JSON.stringify({ version: persist.VERSION, data: "nadac" });
    localStorage.setItem(key, value);
    window.dispatchEvent(Object.assign(new Event("storage"), { storageArea: localStorage, key, newValue: value }));
    expect(onConflict).not.toHaveBeenCalled();
    expect(persist.loadLastSearchSource()).toBe("nadac");
    persist.saveTabState("t1", { type: "nadac", criteria: nadacCriteria, pinnedItems: [] });
    expect(persist.loadNadacTabState("t1")).not.toBeNull();
  });
});

describe("standalone search pins", () => {
  const seed = () => {
    saveRaw(persist.STANDALONE_TAB_IDS.fda, { type: "fda", criteria: fdaCriteria, detailLevel: "package", pinnedItems: [oldItem] });
    saveRaw(persist.STANDALONE_TAB_IDS.nadac, { type: "nadac", criteria: nadacCriteria, pinnedItems: [{ ...oldItem, id: "nadac-pin" }] });
    saveRaw("workspace-fda", { type: "fda", criteria: fdaCriteria, pinnedItems: [{ ...oldItem, id: "workspace-pin" }] });
  };

  it("merges both legacy sources, preserves criteria, and leaves workspace pins independent", () => {
    seed();
    const pins = persist.loadSearchPins().pinnedItems;
    expect(pins.map(pin => pin.id)).toEqual(["i1", "nadac-pin"]);
    persist.saveSearchPins(pins);
    persist.pruneStoredState(["workspace-fda"]);
    expect(persist.loadSearchPins().pinnedItems).toEqual(pins);
    expect(persist.loadFdaTabState(persist.STANDALONE_TAB_IDS.fda)).toMatchObject({
      criteria: fdaCriteria, detailLevel: "package", pinnedItems: [],
    });
    expect(persist.loadNadacTabState(persist.STANDALONE_TAB_IDS.nadac)).toMatchObject({ criteria: nadacCriteria, pinnedItems: [] });
    expect(persist.loadFdaTabState("workspace-fda")?.pinnedItems.map(pin => pin.id)).toEqual(["workspace-pin"]);
  });

  it("keeps an intentionally empty collection empty and never copies shared pins into source state", () => {
    seed();
    persist.saveSearchPins(persist.loadSearchPins().pinnedItems);
    persist.saveSearchPins([]);
    persist.saveStandaloneSearch({ type: "fda", criteria: { ...fdaCriteria, proprietaryName: "humira" }, detailLevel: "product" });
    expect(persist.loadSearchPins().pinnedItems).toEqual([]);
    expect(persist.loadFdaTabState(persist.STANDALONE_TAB_IDS.fda)?.pinnedItems).toEqual([]);
  });

  it("validates shared pins individually and deduplicates legacy ids", () => {
    seed();
    saveRaw(persist.STANDALONE_TAB_IDS.nadac, { type: "nadac", criteria: nadacCriteria, pinnedItems: [oldItem] });
    expect(persist.loadSearchPins().pinnedItems.map(pin => pin.id)).toEqual(["i1"]);
    sessionStorage.setItem("drugpricing.v1.search-pins", JSON.stringify({ version: 1, data: { pinnedItems: [null, oldItem, { kind: "chart" }] } }));
    expect(persist.loadSearchPins().pinnedItems.map(pin => pin.id)).toEqual(["i1"]);
  });

  it("preserves both legacy collections when saving shared snapshots fails", async () => {
    seed();
    // Moves the legacy keys into this tab's session.
    expect(persist.loadSearchPins().pinnedItems).toHaveLength(2);
    const session = sessionStorage;
    const getItem = session.getItem.bind(session);
    const before = Object.values(persist.STANDALONE_TAB_IDS).map(id => getItem(persist.tabKey(id)));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const toast = (await import("react-hot-toast")).default;
    const error = vi.spyOn(toast, "error").mockReturnValue("storage-error");
    vi.stubGlobal("sessionStorage", { getItem, setItem: (key: string, value: string) => {
      if (key.endsWith(".search-pins")) throw new Error("quota");
      session.setItem(key, value);
    } });
    persist.saveSearchPins(persist.loadSearchPins().pinnedItems);
    expect(Object.values(persist.STANDALONE_TAB_IDS).map(id => getItem(persist.tabKey(id)))).toEqual(before);
    persist.saveStandaloneSearch({ type: "fda", criteria: { ...fdaCriteria, proprietaryName: "humira" }, detailLevel: "product" });
    expect(persist.loadFdaTabState(persist.STANDALONE_TAB_IDS.fda)?.pinnedItems.map(pin => pin.id)).toEqual(["i1"]);
    expect(error).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    error.mockRestore();
  });
});

describe("standalone Search in this browser tab only", () => {
  const legacyKeys = () => [
    persist.tabKey(persist.STANDALONE_TAB_IDS.fda),
    persist.tabKey(persist.STANDALONE_TAB_IDS.nadac),
    `drugpricing.v${persist.VERSION}.search-pins`,
  ];
  const envelope = (data: unknown) => JSON.stringify({ version: persist.VERSION, data });
  const pin = { ...oldItem, id: "search-pin" };
  /** Search state as an older version saved it, in localStorage. */
  const plantLegacy = () => {
    saveRaw(persist.STANDALONE_TAB_IDS.fda, { type: "fda", criteria: fdaCriteria, detailLevel: "package", pinnedItems: [] });
    saveRaw(persist.STANDALONE_TAB_IDS.nadac, { type: "nadac", criteria: nadacCriteria, pinnedItems: [] });
    localStorage.setItem(`drugpricing.v${persist.VERSION}.search-pins`, envelope({ pinnedItems: [pin] }));
    return legacyKeys().map(key => localStorage.getItem(key));
  };
  const appKeys = (storage: Storage) => Object.keys(storage).filter(key => key.startsWith("drugpricing."));

  it("saves Search criteria and pins to sessionStorage, never to localStorage", () => {
    persist.saveStandaloneSearch({ type: "fda", criteria: fdaCriteria, detailLevel: "product" });
    persist.saveStandaloneSearch({ type: "nadac", criteria: nadacCriteria });
    persist.saveSearchPins([{ ...pin, dateWindow: FULL_WINDOW } as ExplorerItem]);

    expect(appKeys(localStorage)).toEqual([]);
    expect(appKeys(sessionStorage).sort()).toEqual(legacyKeys().sort());
    expect(persist.loadFdaTabState(persist.STANDALONE_TAB_IDS.fda)).toMatchObject({ criteria: fdaCriteria, detailLevel: "product" });
    expect(persist.loadNadacTabState(persist.STANDALONE_TAB_IDS.nadac)).toMatchObject({ criteria: nadacCriteria });
    expect(persist.loadSearchPins().pinnedItems.map(item => item.id)).toEqual(["search-pin"]);
  });

  it("keeps the workspace, its tabs, Settings and the last Search source in localStorage", () => {
    persist.saveWorkspace({ tabs: [{ id: "t1", title: "FDA", type: "fda" }], layoutMode: "single", paneAssignment: ["t1"] });
    persist.saveTabState("t1", { type: "fda", criteria: fdaCriteria, detailLevel: "product", pinnedItems: [] });
    persist.saveSettings(persist.loadSettings());
    persist.saveLastSearchSource("nadac");
    expect(appKeys(localStorage)).toHaveLength(4);
    expect(appKeys(sessionStorage)).toEqual([]);
  });

  it("moves legacy Search state into this tab's session on load and deletes it", () => {
    const legacy = plantLegacy();
    persist.pruneStoredState([]);
    expect(appKeys(localStorage)).toEqual([]);
    expect(legacyKeys().map(key => sessionStorage.getItem(key))).toEqual(legacy);
    expect(persist.loadSearchPins().pinnedItems.map(item => item.id)).toEqual(["search-pin"]);
    expect(persist.loadNadacTabState(persist.STANDALONE_TAB_IDS.nadac)).toMatchObject({ criteria: nadacCriteria });
  });

  it("moves legacy state before the first read, without waiting for the workspace", () => {
    plantLegacy();
    expect(persist.loadFdaTabState(persist.STANDALONE_TAB_IDS.fda)).toMatchObject({ criteria: fdaCriteria });
    expect(appKeys(localStorage)).toEqual([]);
  });

  it("keeps a valid session copy, letting the legacy key go without a write", () => {
    const session = envelope({ pinnedItems: [] });
    sessionStorage.setItem(legacyKeys()[2], session);
    plantLegacy();
    persist.pruneStoredState([]);
    expect(sessionStorage.getItem(legacyKeys()[2])).toBe(session);
    expect(persist.loadSearchPins().pinnedItems).toEqual([]);
    expect(appKeys(localStorage)).toEqual([]);
  });

  it("deletes a legacy value it can't read without copying it", () => {
    localStorage.setItem(legacyKeys()[2], "not JSON");
    localStorage.setItem(legacyKeys()[0], envelope(["not an object"]));
    persist.pruneStoredState([]);
    expect(appKeys(localStorage)).toEqual([]);
    expect(appKeys(sessionStorage)).toEqual([]);
  });

  it("replaces a session value it can't read with the legacy one", () => {
    sessionStorage.setItem(legacyKeys()[2], "not JSON");
    const legacy = plantLegacy();
    persist.pruneStoredState([]);
    expect(sessionStorage.getItem(legacyKeys()[2])).toBe(legacy[2]);
  });

  it("keeps a legacy key whose session write failed, through pruning, for a later load to move", async () => {
    const legacy = plantLegacy();
    const local = localStorage;
    const session = memoryStorage();
    await loadPage(local, failingWrites(session));
    persist.pruneStoredState([]);
    expect(legacyKeys().map(key => localStorage.getItem(key))).toEqual(legacy);

    await loadPage(local, session);
    persist.pruneStoredState([]);
    expect(appKeys(localStorage)).toEqual([]);
    expect(legacyKeys().map(key => sessionStorage.getItem(key))).toEqual(legacy);
  });

  it("goes on saving Search after another window makes the workspace read-only", () => {
    persist.watchOtherWindows(() => {});
    window.dispatchEvent(storageEvent(persist.tabKey("other"), "written elsewhere"));
    expect(persist.isStorageReadOnly()).toBe(true);

    persist.saveStandaloneSearch({ type: "nadac", criteria: nadacCriteria });
    persist.saveSearchPins([]);
    expect(persist.loadNadacTabState(persist.STANDALONE_TAB_IDS.nadac)).toMatchObject({ criteria: nadacCriteria });
    expect(sessionStorage.getItem(legacyKeys()[2])).not.toBeNull();
    expect(persist.saveTabState("t1", { type: "nadac", criteria: nadacCriteria, pinnedItems: [] })).toBe(false);
  });

  it("isn't made read-only by another window moving or writing legacy Search keys", () => {
    const onConflict = vi.fn();
    persist.watchOtherWindows(onConflict);
    for (const key of legacyKeys()) {
      window.dispatchEvent(storageEvent(key, null));
      window.dispatchEvent(storageEvent(key, "written by an older version"));
    }
    expect(onConflict).not.toHaveBeenCalled();
  });

  it("warns once about failed Search saves, in their own words, apart from the workspace's", async () => {
    const toast = (await import("react-hot-toast")).default;
    const error = vi.spyOn(toast, "error").mockReturnValue("storage-error");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("sessionStorage", failingWrites(memoryStorage()));
    vi.stubGlobal("localStorage", failingWrites(memoryStorage()));
    persist.saveStandaloneSearch({ type: "nadac", criteria: nadacCriteria });
    persist.saveSearchPins([]);
    persist.saveTabState("t1", { type: "nadac", criteria: nadacCriteria, pinnedItems: [] });
    persist.saveSettings(persist.loadSettings());
    expect(error.mock.calls.map(call => call[0])).toEqual([
      "Couldn't save this search in this tab: browser storage is full or unavailable.",
      "Couldn't save your workspace: browser storage is full or unavailable.",
    ]);
    warn.mockRestore();
    error.mockRestore();
  });
});
