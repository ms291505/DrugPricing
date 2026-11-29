/*
 * The Labeler field's matching. The server sends every labeler group once (`getFdaLabelers`), and
 * the field matches typed text against it here, misspellings included, so suggestions are instant
 * and what's typed never leaves the browser.
 */

import { buildNameIndex, matchNames, type MatchTier, type NameIndex } from "./nameMatch";

export { osaDistance, type MatchTier } from "./nameMatch";

/** A labeler: one company's spellings and labeler codes (server `LabelerGroups`). */
export type LabelerGroup = {
  /** The spelling with the most products. */
  name: string,
  /** The first segments of its product NDCs, sorted. */
  codes: string[],
  /** Its other spellings, one per normalized form. */
  spellings: string[],
  productCount: number,
  hasRx: boolean,
  hasPrices: boolean,
  hasRxPrices: boolean,
};

/** A picked labeler, as criteria store it: the chip's name and the codes the search sends. */
export type LabelerChoice = { name: string, codes: string[] };

/** The page's Include boxes, which decide the labelers offered. */
export type LabelerFlags = { includeOtc: boolean, includeWithoutPrices: boolean };

const CORPORATE_WORDS = new Set(["inc", "llc", "lp", "ltd", "limited", "corp", "corporation", "co", "company", "plc", "sa", "ag", "gmbh"]);

/**
 * A labeler name in the form spellings are compared in: lower case, apostrophes (and the
 * mis-encoded ones FDA's data has) deleted, other punctuation as spaces, and trailing corporate
 * words dropped, never the first word. Mirrors the server's `LabelerGroups.Normalize`; change both.
 */
export function normalizeLabeler(name: string): string {
  const words = name.toLowerCase()
    .replace(/['’`\u0092¿]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);
  while (words.length > 1 && CORPORATE_WORDS.has(words.at(-1)!)) words.pop();
  return words.join(" ");
}

export type LabelerIndex = NameIndex<LabelerGroup>;

/** Indexes a labeler list for `matchLabelers`, by its name and other spellings. Run once per list. */
export const buildLabelerIndex = (groups: LabelerGroup[]): LabelerIndex =>
  buildNameIndex(groups, group => [group.name, ...group.spellings], normalizeLabeler);

export type LabelerMatch = {
  group: LabelerGroup,
  tier: MatchTier,
  /** Within a tier, lower is closer; 0 for tiers 1–3. */
  cost: number,
  /** The spelling that matched, when it isn't the group's name ("Listed as Rexall"). */
  listedAs: string | null,
};

export type LabelerMatches = {
  /** At most `MAX_LABELER_MATCHES`, best first. */
  matches: LabelerMatch[],
  /**
   * Whether a spelling or one of its words starts with the term (tier 1 or 2). When it doesn't,
   * the field says the company may be listed under another name.
   */
  wordStart: boolean,
};

export const MAX_LABELER_MATCHES = 20;
/** The fewest characters matched: "3M" is a labeler. */
export const MIN_LABELER_TERM_LENGTH = 2;

/** Which groups the page could show: those with Rx prices unless an Include box widens it. */
function offered(group: LabelerGroup, flags: LabelerFlags): boolean {
  if (flags.includeOtc && flags.includeWithoutPrices) return true;
  if (flags.includeOtc) return group.hasPrices;
  if (flags.includeWithoutPrices) return group.hasRx;
  return group.hasRxPrices;
}

/** The labelers typed text matches, best first, among those the Include boxes offer. */
export function matchLabelers(index: LabelerIndex, typed: string, flags: LabelerFlags): LabelerMatches {
  const term = normalizeLabeler(typed);
  // The normalized term: "a." is one letter.
  if (term.length < MIN_LABELER_TERM_LENGTH) return { matches: [], wordStart: false };

  const matches = matchNames(index, term, {
    offered: group => offered(group, flags),
    ignoredWords: CORPORATE_WORDS,
    // The larger labeler first, then by name.
    compare: (a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name),
  });
  return {
    matches: matches.slice(0, MAX_LABELER_MATCHES).map(({ entry: group, position, tier, cost, spelling }) => ({
      group, tier, cost, listedAs: listedAs(group, index.spellings[position][spelling], spelling),
    })),
    wordStart: matches.some(match => match.tier <= 2),
  };
}

/** The original spelling behind a matched normalized one, or null when it's the group's name. */
function listedAs(group: LabelerGroup, form: string, spelling: number): string | null {
  if (spelling === 0) return null;
  const original = group.spellings.find(original => normalizeLabeler(original) === form) ?? null;
  return original === group.name ? null : original;
}

/** The distinct labeler codes picks search, which `MAX_LABELER_CODES` limits. */
export const labelerCodeCount = (choices: LabelerChoice[]): number =>
  new Set(choices.flatMap(choice => choice.codes)).size;

/** The search's labeler codes: distinct and sorted, so the order of picks doesn't matter. */
export const labelerCodes = (choices: LabelerChoice[]): string[] =>
  [...new Set(choices.flatMap(choice => choice.codes))].sort();

/**
 * Whether a product is one of the labelers' codes: its NDC starts with a code and a dash. The
 * same rule as the server's `ProductNdc LIKE 'code-%'`, so filtering a load in the client shows
 * what a load narrowed by the server would. No codes: every product.
 */
export const matchesLabelerCodes = (productNdc: string, codes: string[]): boolean =>
  codes.length === 0 || codes.some(code => productNdc.startsWith(code + "-"));
