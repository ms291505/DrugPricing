/*
 * What a search term must be to run: the length minimums and the generic-word rule. The server
 * owns them (`server/Constants/SearchRules.cs`) and serves them from app-init as `searchRules`;
 * the client applies the same rule so it never sends a search the server refuses, and so it can
 * say why Search is disabled. The two copies must split words identically:
 * `shared/search-rule-examples.json` holds the cases both test suites run.
 */

export type SearchRules = {
  minNdcDescriptionLength: number,
  minNdcLength: number,
  maxNdcLength: number,
  minFdaNameLength: number,
  /**
   * FDA dosage-form and route words plus the server's fixed list (abbreviations, release words,
   * salt suffixes, units, store brands). OTC label words such as "relief" and "allergy" are not
   * in it: they narrow a search. The autocomplete's `STRENGTH_UNITS` (`drugNames.ts`) parses
   * strengths for matching; each of its alphanumeric units must also be a generic word.
   */
  genericWords: ReadonlySet<string>,
  /** Words found whole in the data that are part of a generic word, such as "integra" in "disintegrating". */
  wholeWords: ReadonlySet<string>,
};

/**
 * A term's words: split on every character that isn't an ASCII letter or digit, empty words
 * dropped, each lowercased. Split before lowercasing, as the server does, so a non-ASCII letter
 * that lowercases to an ASCII one ("İ") stays a separator.
 */
export const splitWords = (term: string): string[] =>
  term.split(/[^A-Za-z0-9]+/).filter(Boolean).map(word => word.toLowerCase());

const DIGITS = /^[0-9]+$/;
const LEADING_DIGITS = /^[0-9]+/;

/** Every proper substring of a generic word, built once per rules object. */
const genericPartsCache = new WeakMap<ReadonlySet<string>, ReadonlySet<string>>();

function genericParts(genericWords: ReadonlySet<string>): ReadonlySet<string> {
  let parts = genericPartsCache.get(genericWords);
  if (!parts) {
    const built = new Set<string>();
    for (const word of genericWords) {
      for (let start = 0; start < word.length; start++) {
        for (let end = start + 1; end <= word.length; end++) {
          if (end - start < word.length) built.add(word.slice(start, end));
        }
      }
    }
    parts = built;
    genericPartsCache.set(genericWords, parts);
  }
  return parts;
}

/**
 * A word is generic when it is all digits ("10"), a generic word, digits followed by a generic
 * word ("10mg"), or part of a generic word that isn't a whole-word exception ("ablet"):
 * description search is a contains match, so "ablet" finds what "tablet" does.
 */
export function isGenericWord(word: string, rules: SearchRules): boolean {
  if (DIGITS.test(word) || rules.genericWords.has(word)) return true;
  const letters = word.replace(LEADING_DIGITS, "");
  if (letters.length < word.length && rules.genericWords.has(letters)) return true;
  return !rules.wholeWords.has(word) && genericParts(rules.genericWords).has(word);
}

/**
 * Whether a term names a drug: at least one of its words is not generic. "tablet" and
 * "10 mg tablet" don't; "metformin tablet" and "allergy relief" do. A term with no words, such as
 * "_____", doesn't.
 */
export const isSearchableTerm = (term: string, rules: SearchRules): boolean =>
  splitWords(term).some(word => !isGenericWord(word, rules));

/** The field message for a term that doesn't name a drug. It stays in the browser. */
export const blockedTermMessage = (term: string) =>
  `“${term.trim()}” doesn’t name a drug. Add one, as in “metformin tablet”.`;
