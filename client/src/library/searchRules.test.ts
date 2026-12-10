import { describe, expect, it } from "vitest";
import examples from "../../../shared/search-rule-examples.json";
import { STRENGTH_UNITS } from "./drugNames";
import { blockedTermMessage, isGenericWord, isSearchableTerm, splitWords, type SearchRules } from "./searchRules";

// The same cases the server's xUnit tests run, so the two copies of the rule can't drift.
const rules: SearchRules = {
  minNdcDescriptionLength: 5,
  minNdcLength: 5,
  maxNdcLength: 11,
  minFdaNameLength: 5,
  genericWords: new Set(examples.genericWords),
  wholeWords: new Set(examples.wholeWords),
};

describe("isSearchableTerm on the shared examples", () => {
  it.each(examples.cases)("$term -> $searchable", ({ term, searchable }) => {
    expect(isSearchableTerm(term, rules)).toBe(searchable);
  });
});

describe("generic words", () => {
  it("includes every alphanumeric strength unit the autocomplete parses", () => {
    for (const unit of STRENGTH_UNITS) {
      // "%" is a separator, never a word.
      if (/^[a-z0-9]+$/i.test(unit)) expect(isGenericWord(unit, rules), unit).toBe(true);
    }
  });

  it("treats digits, digits plus a generic word, and parts of a generic word as generic", () => {
    expect(isGenericWord("10", rules)).toBe(true);
    expect(isGenericWord("10mg", rules)).toBe(true);
    expect(isGenericWord("ablet", rules)).toBe(true);
    expect(isGenericWord("integra", rules)).toBe(false);
    expect(isGenericWord("eliquis", rules)).toBe(false);
  });
});

describe("splitWords", () => {
  it("splits on every non-alphanumeric character, lowercases, and drops empty words", () => {
    expect(splitWords("  Metformin HCl, 500-MG_tablet ")).toEqual(["metformin", "hcl", "500", "mg", "tablet"]);
    expect(splitWords("0.9%Saline")).toEqual(["0", "9", "saline"]);
    expect(splitWords("_____")).toEqual([]);
    expect(splitWords("")).toEqual([]);
  });

  it("keeps a non-ASCII letter that lowercases to ASCII as a separator", () => {
    expect(splitWords("İ")).toEqual([]);
  });
});

describe("blockedTermMessage", () => {
  it("quotes the trimmed term", () => {
    expect(blockedTermMessage("  tablet ")).toBe("“tablet” doesn’t name a drug. Add one, as in “metformin tablet”.");
  });
});
