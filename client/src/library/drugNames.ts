/*
 * Suggestions for the drug-name fields: NADAC Description, FDA Brand name and FDA Generic name.
 * The server sends each source's names once (`getNadacNames`, `getFdaNames`), and the fields
 * match typed text against them here with the shared matcher (`nameMatch.ts`), misspellings
 * included, so suggestions are instant and what's typed never leaves the browser until Search.
 */

import type { DateWindow } from "./dates";
import { buildNameIndex, matchNames, type MatchTier, type NameIndex } from "./nameMatch";

/** A NADAC description as search matches it, with the dates its NDCs were priced. */
export type NadacName = {
  name: string,
  ndcCount: number,
  firstAsOfDate: Date,
  lastAsOfDate: Date,
  /** Prescription (not OTC) prices only; null when it has none. */
  firstRxAsOfDate: Date | null,
  lastRxAsOfDate: Date | null,
};

/** The NADAC names and every loaded as-of date, ascending, which the search window snaps to. */
export type NadacNameList = { names: NadacName[], asOfDates: Date[] };

export type FdaNameField = "brand" | "generic";

/** A priced FDA brand or generic name. */
export type FdaName = {
  field: FdaNameField,
  name: string,
  productCount: number,
  /** Has a prescription product with a priced package. */
  hasRx: boolean,
};

/** The fewest normalized characters that suggest. */
export const MIN_SUGGEST_LENGTH = 3;
export const MAX_SUGGESTIONS = 10;

/**
 * A drug name in the form typed text is compared in: lower case, and punctuation as spaces,
 * except a decimal point between digits ("0.5") and `%`, which is a word of its own, so "0.5"
 * matches "0.5%" as a whole number. Numbers keep their value: thousands separators are dropped
 * ("1,000" is "1000") and a leading decimal point gets its zero (".5" is "0.5").
 */
export function normalizeDrugName(text: string): string {
  return text.toLowerCase()
    .replace(/(?<=\d),(?=\d{3}(?!\d))/g, "")
    .replace(/(?<![\p{L}\p{N}.])\.(?=\d)/gu, "0.")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ")
    .replace(/[^\p{L}\p{N}.%]+/gu, " ")
    .replace(/%/g, " % ")
    .split(" ")
    .filter(Boolean)
    .join(" ");
}

/** A word with a digit matches only an equal word: "10" never finds "100", nor "0.5" "10.5". */
const isExactWord = (word: string) => /\d/.test(word);

const STRENGTH_UNITS = new Set(["mg", "mcg", "ml", "g", "%", "unit", "units"]);
const NUMBER = /^\d+(\.\d+)?$/;
const NUMBER_WITH_UNIT = /^\d+(\.\d+)?(mg|mcg|ml|g|%|units?)$/;
const isStrengthWord = (word: string) => NUMBER.test(word) || STRENGTH_UNITS.has(word) || NUMBER_WITH_UNIT.test(word);

/** The numbers of a normalized name's strengths ("500 mg", "500mg"), not of words like "b12". */
const strengthNumbers = (normalized: string) => normalized.split(" ")
  .filter(word => NUMBER.test(word) || NUMBER_WITH_UNIT.test(word))
  .map(word => /^[\d.]+/.exec(word)![0]);

/**
 * Most FDA brand and generic names hold no strength, so after the whole term, a typed strength
 * ("metformin hcl 500", "500mg") is dropped while another word remains. A word that only holds a
 * digit ("b12") stays.
 */
function withoutStrengths(term: string): string {
  const words = term.split(" ");
  const kept = words.filter(word => !isStrengthWord(word));
  return kept.length > 0 ? kept.join(" ") : term;
}

/**
 * Whether typed text ends in a number still being typed after a drug name ("metformin hcl 50"):
 * the last word is a number, nothing follows it, not even a space, and another word isn't a
 * strength. Such a number may then complete ("500"), when nothing matches it whole.
 */
function endsInUnfinishedNumber(typed: string, term: string): boolean {
  const words = term.split(" ");
  return /\d\.?$/.test(typed) && NUMBER.test(words.at(-1)!) && words.some(word => !isExactWord(word) && !isStrengthWord(word));
}

export type NameSuggestion = {
  name: string,
  /** 1–3 are matches, 4 a likely misspelling ("Did you mean"). */
  tier: MatchTier,
};

type Weighted = { name: string, weight: number };

/** Within a tier and cost: the most NDCs or products, then the shorter, then by name. */
const compareWeighted = (a: Weighted, b: Weighted) =>
  b.weight - a.weight || a.name.length - b.name.length || a.name.localeCompare(b.name);

type WeightedIndex<T> = NameIndex<T & Weighted>;

function buildWeightedIndex<T extends { name: string }>(names: T[], weightOf: (name: T) => number): WeightedIndex<T> {
  const entries = names.map(name => ({ ...name, weight: weightOf(name) }));
  return buildNameIndex(entries, entry => [entry.name], normalizeDrugName, isExactWord);
}

function suggest<T>(index: WeightedIndex<T>, term: string, offered: (entry: T & Weighted) => boolean, openLast = false): NameSuggestion[] {
  return matchNames(index, term, { offered, compare: compareWeighted, exact: isExactWord, openLast })
    .slice(0, MAX_SUGGESTIONS)
    .map(({ entry, tier }) => ({ name: entry.name, tier }));
}

export type NadacNameIndex = WeightedIndex<NadacName> & {
  /** The as-of calendar in ms, ascending. */
  calendar: number[],
};

/** Indexes the NADAC names for `suggestNadacNames`. Run once per list. */
export function buildNadacNameIndex({ names, asOfDates }: NadacNameList): NadacNameIndex {
  return { ...buildWeightedIndex(names, name => name.ndcCount), calendar: asOfDates.map(date => date.getTime()) };
}

/** An FDA name with its strengths' numbers, which a dropped typed strength must not contradict. */
type IndexedFdaName = FdaName & { numbers: string[] };

export type FdaNameIndexes = Record<FdaNameField, WeightedIndex<IndexedFdaName>>;

/** Indexes the FDA names for `suggestFdaNames`, one index per field. Run once per list. */
export function buildFdaNameIndexes(names: FdaName[]): FdaNameIndexes {
  const index = (field: FdaNameField) => buildWeightedIndex(
    names.filter(name => name.field === field).map(name => ({ ...name, numbers: strengthNumbers(normalizeDrugName(name.name)) })),
    name => name.productCount,
  );
  return { brand: index("brand"), generic: index("generic") };
}

/**
 * The search window as the server applies it: each bound snapped to a loaded as-of date (the
 * start to the last on or before it, the end to the first on or after it), and a bound outside
 * the loaded dates to the nearest one. An open bound stays open. Null when nothing is loaded.
 * The same rule as the server's `SnapMinSearchDateAsync` and `SnapMaxSearchDateAsync`.
 */
export function snapToCalendar({ start, end }: DateWindow, calendar: number[]): DateWindow | null {
  if (calendar.length === 0) return null;
  const snappedStart = start === null ? null : calendar.findLast(day => day <= start) ?? calendar[0];
  const snappedEnd = end === null ? null : calendar.find(day => day >= end) ?? calendar.at(-1)!;
  return { start: snappedStart, end: snappedEnd };
}

/** The page's Include box and its search window, snapped (`snapToCalendar`). */
export type NadacNameFilter = { includeOtc: boolean, window: DateWindow };

/**
 * Whether a NADAC name could show results: it was priced (Rx unless OTC is included) at some
 * time inside the window, by its first and last as-of dates. A name priced before and after the
 * window but not inside it still passes; that's rare enough to accept.
 */
export function offeredNadacName(name: NadacName, { includeOtc, window }: NadacNameFilter): boolean {
  const first = includeOtc ? name.firstAsOfDate : name.firstRxAsOfDate;
  const last = includeOtc ? name.lastAsOfDate : name.lastRxAsOfDate;
  if (!first || !last) return false;
  return (window.start === null || last.getTime() >= window.start)
    && (window.end === null || first.getTime() <= window.end);
}

/** FDA lists only priced names, so "Results without prices" doesn't change what's offered. */
export const offeredFdaName = (name: FdaName, { includeOtc }: { includeOtc: boolean }): boolean =>
  includeOtc || name.hasRx;

/**
 * The NADAC descriptions typed text matches, best first, within the search's dates. Numbers match
 * whole, except that when nothing does, a number still being typed completes
 * (`endsInUnfinishedNumber`): "metformin hcl 50" finds 500 MG on the way there.
 */
export function suggestNadacNames(index: NadacNameIndex, typed: string, { includeOtc, window }: { includeOtc: boolean, window: DateWindow }): NameSuggestion[] {
  const term = normalizeDrugName(typed);
  if (term.length < MIN_SUGGEST_LENGTH) return [];
  const snapped = snapToCalendar(window, index.calendar);
  if (!snapped) return [];
  const offered = (name: NadacName) => offeredNadacName(name, { includeOtc, window: snapped });
  const whole = suggest(index, term, offered);
  if (whole.length > 0 || !endsInUnfinishedNumber(typed, term)) return whole;
  return suggest(index, term, offered, true);
}

/**
 * The brand or generic names typed text matches, best first. When the whole term matches
 * nothing, a typed strength is dropped, and names with a strength other than one typed are left
 * out: "gynazole 10" doesn't suggest "gynazole 1".
 */
export function suggestFdaNames(indexes: FdaNameIndexes, field: FdaNameField, typed: string, { includeOtc }: { includeOtc: boolean }): NameSuggestion[] {
  const normalized = normalizeDrugName(typed);
  if (normalized.length < MIN_SUGGEST_LENGTH) return [];
  const index = indexes[field];
  const offered = (name: FdaName) => offeredFdaName(name, { includeOtc });
  const whole = suggest(index, normalized, offered);
  const stripped = withoutStrengths(normalized);
  if (whole.length > 0 || stripped === normalized) return whole;
  const typedNumbers = new Set(strengthNumbers(normalized));
  return suggest(index, stripped, name => offered(name) && name.numbers.every(number => typedNumbers.has(number)));
}
