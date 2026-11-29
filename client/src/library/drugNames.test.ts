import { describe, expect, it } from "vitest";
import {
  buildFdaNameIndexes, buildNadacNameIndex, MAX_SUGGESTIONS, normalizeDrugName, offeredNadacName, snapToCalendar,
  suggestFdaNames, suggestNadacNames, type FdaName, type NadacName,
} from "./drugNames";
import { FULL_WINDOW, type DateWindow } from "./dates";
import { FDA_NAMES_FIXTURE, NADAC_CALENDAR_FIXTURE, NADAC_NAMES_FIXTURE } from "./drugNames.fixture";

const day = (text: string) => Date.parse(text);
const toNadacName = (wire: typeof NADAC_NAMES_FIXTURE[number]): NadacName => ({
  name: wire.name,
  ndcCount: wire.ndcCount,
  firstAsOfDate: new Date(wire.firstAsOfDate),
  lastAsOfDate: new Date(wire.lastAsOfDate),
  firstRxAsOfDate: wire.firstRxAsOfDate ? new Date(wire.firstRxAsOfDate) : null,
  lastRxAsOfDate: wire.lastRxAsOfDate ? new Date(wire.lastRxAsOfDate) : null,
});
const calendar = NADAC_CALENDAR_FIXTURE.map(date => new Date(date));
const nadac = buildNadacNameIndex({ names: NADAC_NAMES_FIXTURE.map(toNadacName), asOfDates: calendar });
const fda = buildFdaNameIndexes(FDA_NAMES_FIXTURE as FdaName[]);

const RX_ALL_DATES = { includeOtc: false, window: FULL_WINDOW };
const nadacNames = (typed: string, filter: { includeOtc: boolean, window: DateWindow } = RX_ALL_DATES) =>
  suggestNadacNames(nadac, typed, filter).map(s => s.name);
const fdaNames = (field: "brand" | "generic", typed: string, includeOtc = false) =>
  suggestFdaNames(fda, field, typed, { includeOtc }).map(s => s.name);

describe("normalizeDrugName", () => {
  it("keeps decimal points between digits and percent signs, and spaces other punctuation", () => {
    expect(normalizeDrugName("Acetaminophen/Codeine 300-30 MG")).toBe("acetaminophen codeine 300 30 mg");
    expect(normalizeDrugName("0.5% cream.")).toBe("0.5 % cream");
    expect(normalizeDrugName("Dr. Smith's 2.5mg")).toBe("dr smith s 2.5mg");
  });

  it("keeps a number's value: thousands separators go and a leading decimal point gets its zero", () => {
    expect(normalizeDrugName("ACETAMINOPHEN 1,000 MG/30 ML")).toBe("acetaminophen 1000 mg 30 ml");
    expect(normalizeDrugName("10,000,000 units")).toBe("10000000 units");
    expect(normalizeDrugName("eliquis .5")).toBe("eliquis 0.5");
    expect(normalizeDrugName("1,2-diol")).toBe("1 2 diol");
  });
});

describe("suggestions on the dev names", () => {
  it("corrects misspellings under Did you mean", () => {
    const eliquis = suggestNadacNames(nadac, "eliqus", RX_ALL_DATES);
    expect(eliquis[0]).toMatchObject({ tier: 4 });
    expect(eliquis[0].name).toMatch(/^ELIQUIS/);
    expect(fdaNames("brand", "ozempik")[0]).toBe("Ozempic");
    expect(fdaNames("generic", "semaglutid")[0]).toBe("semaglutide");
    expect(fdaNames("generic", "acetaminophen and codiene")[0]).toMatch(/^acetaminophen and codeine/i);
  });

  it("lists NADAC brands by brand name, so a generic name may suggest nothing there", () => {
    expect(nadacNames("semaglutid")).toEqual([]);
  });

  it("drops a typed strength for FDA names, which hold none, but keeps it for NADAC", () => {
    expect(fdaNames("generic", "metformin hcl 500").some(name => /^metformin/i.test(name))).toBe(true);
    expect(fdaNames("generic", "metformin 500mg").some(name => /^metformin/i.test(name))).toBe(true);
    expect(nadacNames("metformin hcl 500")).toContain("METFORMIN HCL 500 MG TABLET");
  });

  it("matches a number with punctuation by its value", () => {
    expect(nadacNames("eliquis .5")).not.toContain("ELIQUIS 5 MG TABLET");
    const otc = { includeOtc: true, window: FULL_WINDOW };
    expect(nadacNames("acetaminophen 1000 mg", otc)).toContain("ACETAMINOPHEN 1,000 MG/30 ML");
    expect(nadacNames("acetaminophen 1,000", otc)).toContain("ACETAMINOPHEN 1,000 MG/30 ML");
    expect(nadacNames("acetaminophen 000 mg", otc)).not.toContain("ACETAMINOPHEN 1,000 MG/30 ML");
  });

  it("matches FDA names with a typed strength whole first, and never against a different strength", () => {
    expect(fdaNames("brand", "metformin er 750 mg")).toEqual(["Metformin ER 750 mg"]);
    expect(fdaNames("generic", "metformin er 750 mg")).toEqual(["Metformin ER 750 mg"]);
    expect(fdaNames("brand", "gynazole 10")).not.toContain("gynazole 1");
    expect(fdaNames("brand", "gynazole 1")).toContain("gynazole 1");
    expect(fdaNames("brand", "metformin er 750 mcg")).not.toContain("Metformin ER 750 mg");
    expect(fdaNames("brand", "metformin er 750mcg")).not.toContain("Metformin ER 750 mg");
    expect(fdaNames("brand", "metformin er 750")).toContain("Metformin ER 750 mg");
  });

  it("completes a strength still being typed when nothing matches it whole", () => {
    expect(nadacNames("metformin hcl 50")).toContain("METFORMIN HCL 500 MG TABLET");
    expect(nadacNames("metformin hcl 50 ")).toEqual([]);
  });

  it("ranks common short names above long mixes", () => {
    expect(fdaNames("brand", "eliq", true)[0]).toBe("ELIQUIS");
  });

  it("follows the OTC box", () => {
    const otcOnly = FDA_NAMES_FIXTURE.find(name => !name.hasRx)!;
    expect(fdaNames(otcOnly.field as "brand" | "generic", otcOnly.name)).not.toContain(otcOnly.name);
    expect(fdaNames(otcOnly.field as "brand" | "generic", otcOnly.name, true)).toContain(otcOnly.name);
  });

  it("needs three characters and stops at the limit", () => {
    expect(nadacNames("el")).toEqual([]);
    expect(nadacNames("  .. ")).toEqual([]);
    expect(nadacNames("tab").length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
  });
});

describe("numbers match whole words only", () => {
  const name = (text: string, rx = true): NadacName => ({
    name: text, ndcCount: 1, firstAsOfDate: new Date("2024-01-03"), lastAsOfDate: new Date("2024-12-25"),
    firstRxAsOfDate: rx ? new Date("2024-01-03") : null, lastRxAsOfDate: rx ? new Date("2024-12-25") : null,
  });
  const index = buildNadacNameIndex({
    names: ["DRUG 100 MG TABLET", "DRUG 10 MG TABLET", "DRUG 20 MG TABLET", "CREAM 10.5% TUBE", "CREAM 0.5% TUBE", "OTHER 110 MG"].map(n => name(n)),
    asOfDates: [new Date("2024-01-03"), new Date("2024-12-25")],
  });
  const names = (typed: string) => suggestNadacNames(index, typed, RX_ALL_DATES).map(s => s.name);

  it("in prefix, word and substring matches", () => {
    expect(names("drug 10")).toEqual(["DRUG 10 MG TABLET"]);
    expect(names("10 mg")).toEqual(["DRUG 10 MG TABLET"]);
    expect(names("10 mg")).not.toContain("DRUG 20 MG TABLET");
    expect(names("0.5")).toEqual(["CREAM 0.5% TUBE"]);
  });

  it("in fuzzy matches and joins", () => {
    // "drug10" isn't a join of DRUG and 10, and "drgu 10" corrects only the letters.
    expect(names("drug10")).toEqual([]);
    expect(names("drgu 10")).toEqual(["DRUG 10 MG TABLET"]);
  });

  it("except a last number still being typed after a name, when nothing matches whole", () => {
    // DRUG 10 matches whole, so DRUG 100 waits for a third digit.
    expect(names("drug 10")).toEqual(["DRUG 10 MG TABLET"]);
    expect(names("drug 1")).toEqual(["DRUG 10 MG TABLET", "DRUG 100 MG TABLET"]);
    expect(names("drgu 1")).toEqual(["DRUG 10 MG TABLET", "DRUG 100 MG TABLET"]);
    // A space, a unit, or no name ends the completion; "0.5" never becomes "10.5".
    expect(names("drug 1 ")).toEqual([]);
    expect(names("drug 1 mg")).toEqual([]);
    expect(names("11")).toEqual([]);
    expect(names("cream 0.5")).toEqual(["CREAM 0.5% TUBE"]);
    expect(names("cream 10")).toEqual(["CREAM 10.5% TUBE"]);
  });

  it("completes a typed decimal point only to a decimal", () => {
    const creams = buildNadacNameIndex({
      names: ["CREAM 10 MG", "CREAM 10.5 MG", "CREAM 100 MG"].map(n => name(n)),
      asOfDates: [new Date("2024-01-03"), new Date("2024-12-25")],
    });
    const creamNames = (typed: string) => suggestNadacNames(creams, typed, RX_ALL_DATES).map(s => s.name);
    expect(creamNames("cream 10.")).toEqual(["CREAM 10.5 MG"]);
    expect(creamNames("cream 10")).toEqual(["CREAM 10 MG"]);
    const noDecimal = buildNadacNameIndex({
      names: ["CREAM 10 MG", "CREAM 100 MG"].map(n => name(n)),
      asOfDates: [new Date("2024-01-03"), new Date("2024-12-25")],
    });
    expect(suggestNadacNames(noDecimal, "cream 10.", RX_ALL_DATES)).toEqual([]);
  });

  it("keeps a word like B12 that isn't a strength", () => {
    const fdaIndex = buildFdaNameIndexes([
      { field: "generic", name: "vitamin b12", productCount: 1, hasRx: true },
      { field: "generic", name: "vitamin d", productCount: 5, hasRx: true },
    ]);
    expect(suggestFdaNames(fdaIndex, "generic", "vitamin B12", { includeOtc: false }).map(s => s.name)).toEqual(["vitamin b12"]);
    expect(suggestFdaNames(fdaIndex, "generic", "vitamin 500 mg", { includeOtc: false }).map(s => s.name)).toEqual(["vitamin d", "vitamin b12"]);
  });
});

describe("NADAC dates", () => {
  const weekly = ["2024-01-03", "2024-01-10", "2024-01-17", "2024-01-24"].map(day);

  it("snaps the window to loaded days, clamping outside bounds and keeping open ones", () => {
    expect(snapToCalendar({ start: day("2024-01-12"), end: day("2024-01-12") }, weekly))
      .toEqual({ start: day("2024-01-10"), end: day("2024-01-17") });
    expect(snapToCalendar({ start: day("2023-06-01"), end: day("2025-01-01") }, weekly))
      .toEqual({ start: day("2024-01-03"), end: day("2024-01-24") });
    expect(snapToCalendar({ start: null, end: day("2024-01-10") }, weekly)).toEqual({ start: null, end: day("2024-01-10") });
    expect(snapToCalendar(FULL_WINDOW, [])).toBeNull();
  });

  const priced = (first: string, last: string): NadacName => ({
    name: "X", ndcCount: 1, firstAsOfDate: new Date(first), lastAsOfDate: new Date(last), firstRxAsOfDate: new Date(first), lastRxAsOfDate: new Date(last),
  });

  it("offers a name priced inside the window, including on either snapped bound", () => {
    const window = snapToCalendar({ start: day("2024-01-12"), end: day("2024-01-12") }, weekly)!;
    expect(offeredNadacName(priced("2024-01-03", "2024-01-10"), { includeOtc: false, window })).toBe(true);
    expect(offeredNadacName(priced("2024-01-17", "2024-01-24"), { includeOtc: false, window })).toBe(true);
    expect(offeredNadacName(priced("2024-01-24", "2024-01-24"), { includeOtc: false, window })).toBe(false);
    expect(offeredNadacName(priced("2024-01-03", "2024-01-03"), { includeOtc: false, window })).toBe(false);
  });

  it("leaves out names first priced after a custom window that ends in the past", () => {
    const window = snapToCalendar({ start: null, end: day("2024-01-10") }, weekly)!;
    expect(offeredNadacName(priced("2024-01-17", "2024-01-24"), { includeOtc: false, window })).toBe(false);
    expect(offeredNadacName(priced("2024-01-03", "2024-01-24"), { includeOtc: false, window })).toBe(true);
  });

  it("needs Rx prices unless OTC is included", () => {
    const otc: NadacName = { ...priced("2024-01-03", "2024-01-24"), firstRxAsOfDate: null, lastRxAsOfDate: null };
    expect(offeredNadacName(otc, { includeOtc: false, window: FULL_WINDOW })).toBe(false);
    expect(offeredNadacName(otc, { includeOtc: true, window: FULL_WINDOW })).toBe(true);
  });

  it("follows the dates on the dev names: SAIZEN 5 MG VIAL was last priced in 2024-10", () => {
    const lastYear = { start: day("2025-11-11"), end: null };
    expect(nadacNames("saizen 5 mg", { includeOtc: false, window: lastYear })).not.toContain("SAIZEN 5 MG VIAL");
    expect(nadacNames("saizen 5 mg")).toContain("SAIZEN 5 MG VIAL");
  });
});
