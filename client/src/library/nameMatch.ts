/*
 * Matching typed text against a list of names in the browser, misspellings included. The Labeler
 * field (`labelers.ts`) and the drug-name fields (`drugNames.ts`) use it; each caller brings its
 * own normalizing and ranking rules.
 */

/** Where a vocabulary entry occurs: an entry of the list, and one of its spellings (0 is its name). */
type Occurrence = { entry: number, spelling: number };

export type NameIndex<T> = {
  entries: T[],
  /** Each entry's normalized spellings, its name's first, without repeats. */
  spellings: string[][],
  /** Each word of a spelling, to the spellings it's in. */
  words: Map<string, Occurrence[]>,
  /** Each join of 2 or 3 adjacent words ("glaxosmithkline"), to the spellings it's in. */
  joins: Map<string, Occurrence[]>,
};

const addOccurrence = (map: Map<string, Occurrence[]>, key: string, occurrence: Occurrence) => {
  const list = map.get(key);
  if (list) list.push(occurrence); else map.set(key, [occurrence]);
};

/**
 * Indexes a list for `matchNames`. Run once per list. `spellingsOf` gives an entry's spellings,
 * its name first, and `normalize` puts each in the form typed text is compared in. A join never
 * takes a word `exact` marks (`NameMatchOptions.exact`), or joining could match it partly.
 */
export function buildNameIndex<T>(
  entries: T[],
  spellingsOf: (entry: T) => string[],
  normalize: (text: string) => string,
  exact?: (word: string) => boolean,
): NameIndex<T> {
  const words = new Map<string, Occurrence[]>();
  const joins = new Map<string, Occurrence[]>();
  const spellings = entries.map((entry, e) => {
    const forms = [...new Set(spellingsOf(entry).map(normalize))];
    forms.forEach((form, s) => {
      const parts = form.split(" ").filter(Boolean);
      for (const part of new Set(parts)) addOccurrence(words, part, { entry: e, spelling: s });
      for (let i = 0; i < parts.length; i++) {
        for (const size of [2, 3]) {
          if (i + size > parts.length) continue;
          const run = parts.slice(i, i + size);
          if (exact && run.some(exact)) continue;
          addOccurrence(joins, run.join(""), { entry: e, spelling: s });
        }
      }
    });
    return forms;
  });
  return { entries, spellings, words, joins };
}

/**
 * Optimal string alignment distance (Damerau–Levenshtein without repeated edits of one
 * substring), stopping early once it passes `max`.
 */
export function osaDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, prev2[j - 2] + 1);
      row.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

/** The edits a typed word may be from a word it matches: none below 4 letters, 1 to 7, then 2. */
const allowedEdits = (word: string) => word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0;

/** A fuzzy match that is only a word's prefix costs this much more than a whole-word one. */
const PREFIX_COST = 0.5;

/**
 * What matching typed `word` to vocabulary `entry` costs, or null when it doesn't match. A word
 * matches exactly (0), as the entry's prefix when 3+ letters (0.5), or within `allowedEdits` of
 * the whole entry (the edits) or of the entry's prefix of its length (the edits + 0.5).
 */
function wordCost(word: string, entry: string): number | null {
  if (word === entry) return 0;
  const max = allowedEdits(word);
  if (entry.length < word.length - max) return null;
  if (word.length >= 3 && entry.startsWith(word)) return PREFIX_COST;
  if (max === 0) return null;
  let best: number | null = null;
  if (Math.abs(entry.length - word.length) <= max) {
    const edits = osaDistance(word, entry, max);
    if (edits <= max) best = edits;
  }
  if (entry.length > word.length) {
    const edits = osaDistance(word, entry.slice(0, word.length), max);
    if (edits <= max && (best === null || edits + PREFIX_COST < best)) best = edits + PREFIX_COST;
  }
  return best;
}

/**
 * How an entry matched, best first: (1) a spelling starts with the term, (2) a word of a spelling
 * does, (3) a spelling holds it, (4) a fuzzy match ("Did you mean").
 */
export type MatchTier = 1 | 2 | 3 | 4;

export type NameMatch<T> = {
  entry: T,
  /** The entry's position in the indexed list. */
  position: number,
  tier: MatchTier,
  /** Within a tier, lower is closer; 0 for tiers 1–3. */
  cost: number,
  /** The normalized spelling that matched, as its position in the entry's (0 is its name). */
  spelling: number,
};

export type NameMatchOptions<T> = {
  /** Whether the page could show the entry; others never match. */
  offered: (entry: T) => boolean,
  /** Typed words the fuzzy tier skips when others remain (labelers' "inc", "llc"). */
  ignoredWords?: Set<string>,
  /** Orders entries within a tier at equal cost: below zero puts `a` first. */
  compare: (a: T, b: T) => number,
  /**
   * Typed words that match only a whole, equal word, in every tier: no prefix, no edits, no part
   * of a longer word, and never inside a join ("10" doesn't find "100"). Index with the same rule.
   */
  exact?: (word: string) => boolean,
  /**
   * The term's last word, though exact, may also be the start of a longer word: a number still
   * being typed ("50" finds "500"). For a fallback when the term matches nothing exactly.
   */
  openLast?: boolean,
};

/** Each matched spelling's lowest cost, keyed by entry, then spelling. */
type Costs = Map<number, Map<number, number>>;

function setLower(costs: Costs, { entry, spelling }: Occurrence, cost: number) {
  let bySpelling = costs.get(entry);
  if (!bySpelling) costs.set(entry, bySpelling = new Map<number, number>());
  const current = bySpelling.get(spelling);
  if (current === undefined || cost < current) bySpelling.set(spelling, cost);
}

/** How a typed word matches vocabulary: `wordCost`, only an equal word, or an equal word or its prefix. */
type WordMode = "fuzzy" | "exact" | "prefix";

const prefixCost = (word: string, entry: string) => entry === word ? 0 : entry.startsWith(word) ? PREFIX_COST : null;

function vocabularyCosts(word: string, vocabulary: Map<string, Occurrence[]>, mode: WordMode): Costs {
  const costs: Costs = new Map();
  if (mode === "exact") {
    for (const occurrence of vocabulary.get(word) ?? []) setLower(costs, occurrence, 0);
    return costs;
  }
  for (const [entry, occurrences] of vocabulary) {
    const cost = mode === "prefix" ? prefixCost(word, entry) : wordCost(word, entry);
    if (cost === null) continue;
    for (const occurrence of occurrences) setLower(costs, occurrence, cost);
  }
  return costs;
}

/**
 * Tier 4: every word of the term (ignored words aside) matches a word of one spelling, at the
 * sum of their costs; or the whole term, spaces removed, matches a word or 2–3 adjacent words
 * joined ("glaxo smith kline"). The lowest cost per entry, with the spelling it came from.
 */
function fuzzyMatches<T>(
  index: NameIndex<T>,
  term: string,
  ignoredWords: Set<string> | undefined,
  exact: ((word: string) => boolean) | undefined,
  openLast: boolean,
): Map<number, { cost: number, spelling: number }> {
  const all = term.split(" ");
  const meaningful = ignoredWords ? all.filter(word => !ignoredWords.has(word)) : all;
  const words = meaningful.length > 0 ? meaningful : all;
  const best = new Map<number, { cost: number, spelling: number }>();
  const consider = (entry: number, spelling: number, cost: number) => {
    const current = best.get(entry);
    if (!current || cost < current.cost) best.set(entry, { cost, spelling });
  };

  const modeOf = (word: string, i: number): WordMode =>
    !exact?.(word) ? "fuzzy" : openLast && i === words.length - 1 ? "prefix" : "exact";
  const perWord = words.map((word, i) => vocabularyCosts(word, index.words, modeOf(word, i)));
  for (const [entry, bySpelling] of perWord[0]) {
    for (const [spelling, firstCost] of bySpelling) {
      let cost = firstCost;
      for (const costs of perWord.slice(1)) {
        const wordCost = costs.get(entry)?.get(spelling);
        if (wordCost === undefined) { cost = Infinity; break; }
        cost += wordCost;
      }
      if (cost !== Infinity) consider(entry, spelling, cost);
    }
  }

  // A join of typed words that holds an exact one could match it partly.
  if (all.length > 1 && !(exact && all.some(exact))) {
    const joined = all.join("");
    for (const vocabulary of [index.words, index.joins]) {
      for (const [entry, bySpelling] of vocabularyCosts(joined, vocabulary, "fuzzy")) {
        for (const [spelling, cost] of bySpelling) consider(entry, spelling, cost);
      }
    }
  }
  return best;
}

/**
 * Tiers 1–3 for a term whose first or last word is exact: the term must sit in the spelling with
 * those words whole (a word inside the term is whole already, between spaces in both). Null when
 * no place in the spelling qualifies.
 */
function boundedTier(form: string, term: string, wholeStart: boolean, wholeEnd: boolean): MatchTier | null {
  let best: MatchTier | null = null;
  for (let at = form.indexOf(term); at !== -1; at = form.indexOf(term, at + 1)) {
    const end = at + term.length;
    if (wholeStart && at > 0 && form[at - 1] !== " ") continue;
    if (wholeEnd && end < form.length && form[end] !== " ") continue;
    const tier: MatchTier = at === 0 ? 1 : form[at - 1] === " " ? 2 : 3;
    if (best === null || tier < best) best = tier;
    if (best === 1) break;
  }
  return best;
}

/**
 * The offered entries a normalized term matches, all of them, best first: by tier, then cost, then
 * `compare`. The caller checks the term's length and cuts the list.
 */
export function matchNames<T>(index: NameIndex<T>, term: string, options: NameMatchOptions<T>): NameMatch<T>[] {
  const matches: NameMatch<T>[] = [];
  const matched = new Set<number>();
  const termWords = term.split(" ");
  const wholeStart = !!options.exact?.(termWords[0]);
  const wholeEnd = !options.openLast && !!options.exact?.(termWords.at(-1)!);
  const tierIn = (form: string): MatchTier | null => wholeStart || wholeEnd
    ? boundedTier(form, term, wholeStart, wholeEnd)
    : form.startsWith(term) ? 1 : form.includes(" " + term) ? 2 : form.includes(term) ? 3 : null;
  const add = (entry: number, tier: MatchTier, cost: number, spelling: number) => {
    matched.add(entry);
    matches.push({ entry: index.entries[entry], position: entry, tier, cost, spelling });
  };

  index.spellings.forEach((forms, e) => {
    if (!options.offered(index.entries[e])) return;
    let best: MatchTier | null = null;
    let bestSpelling = 0;
    forms.forEach((form, s) => {
      const tier = tierIn(form);
      if (tier !== null && (best === null || tier < best)) {
        best = tier;
        bestSpelling = s;
      }
    });
    if (best !== null) add(e, best, 0, bestSpelling);
  });

  for (const [entry, { cost, spelling }] of fuzzyMatches(index, term, options.ignoredWords, options.exact, !!options.openLast)) {
    if (!matched.has(entry) && options.offered(index.entries[entry])) add(entry, 4, cost, spelling);
  }

  return matches.sort((a, b) => a.tier - b.tier || a.cost - b.cost || options.compare(a.entry, b.entry));
}
