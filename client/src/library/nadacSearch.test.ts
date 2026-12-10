import { describe, expect, it } from "vitest";
import examples from "../../../shared/search-rule-examples.json";
import { isBlockedNadacDescription, isValidNadacSearch, nadacTabTitle } from "./nadacSearch";
import { toStoredNadacNdc } from "./ndc";
import type { SearchRules } from "./searchRules";

const rules: SearchRules = {
  minNdcDescriptionLength: 5,
  minNdcLength: 5,
  maxNdcLength: 11,
  minFdaNameLength: 5,
  genericWords: new Set(examples.genericWords),
  wholeWords: new Set(examples.wholeWords),
};

describe("nadacTabTitle", () => {
  it("takes a description of exactly the minimum length", () => {
    const description = "a".repeat(rules.minNdcDescriptionLength);
    expect(nadacTabTitle(description, "", rules)).toBe(description.toUpperCase());
  });

  it("trims the description before measuring and naming", () => {
    expect(nadacTabTitle("  eliquis ", "", rules)).toBe("ELIQUIS");
    // Long enough only with its spaces.
    expect(nadacTabTitle("abcd ", "", rules)).toBeNull();
    expect(nadacTabTitle("  abc  ", "3089321", rules)).toBe("NDC 3089321");
  });

  it("prefers the description when both fields are filled", () => {
    expect(nadacTabTitle("eliquis", "3089321", rules)).toBe("ELIQUIS");
  });

  it("falls back to the stored NDC", () => {
    expect(nadacTabTitle("", "3089321", rules)).toBe("NDC 3089321");
    expect(nadacTabTitle("tab", "3089321", rules)).toBe("NDC 3089321");
  });

  it("applies the lengths but not the word rule, so a restored blocked tab's title is recognized", () => {
    expect(nadacTabTitle("tablet", "", rules)).toBe("TABLET");
  });

  it("applies no length without rules", () => {
    expect(nadacTabTitle("abc", "", null)).toBe("ABC");
    expect(nadacTabTitle("", "", null)).toBeNull();
  });
});

describe("isValidNadacSearch", () => {
  it("doesn't count spaces around the description", () => {
    expect(isValidNadacSearch("abcd ", "", rules)).toBe(false);
    expect(isValidNadacSearch("abcde", "", rules)).toBe(true);
    expect(isValidNadacSearch("", "3089321", rules)).toBe(true);
  });

  // Not for blocked terms: a blocked description still gets a title (see nadacTabTitle), so
  // the equivalence holds only for inputs that name a drug.
  it("is valid exactly when the tab gets a title, for terms that aren't blocked", () => {
    for (const [description, ndc] of [["abcd ", ""], ["  abc  ", "308"], ["eliquis", ""], ["", "3089321"]]) {
      expect(isValidNadacSearch(description, ndc, rules)).toBe(nadacTabTitle(description, ndc, rules) !== null);
    }
  });

  it("refuses a generic description, even with a valid NDC", () => {
    expect(isValidNadacSearch("tablet", "", rules)).toBe(false);
    expect(isValidNadacSearch("tablet", "3089321", rules)).toBe(false);
    expect(isBlockedNadacDescription("tablet", rules)).toBe(true);
  });

  it("drops a short description, so a valid NDC searches alone", () => {
    expect(isValidNadacSearch("tab", "3089321", rules)).toBe(true);
    expect(isBlockedNadacDescription("tab", rules)).toBe(false);
  });

  it("accepts a generic word that comes with a drug name", () => {
    expect(isValidNadacSearch("metformin tablet", "", rules)).toBe(true);
  });

  describe("without rules", () => {
    it("applies no checks of its own", () => {
      expect(isValidNadacSearch("abc", "", null)).toBe(true);
      expect(isValidNadacSearch("tablet", "", null)).toBe(true);
      expect(isValidNadacSearch("", "1234", null)).toBe(true);
      expect(isValidNadacSearch("", "12a45", null)).toBe(false);
      expect(isValidNadacSearch("", "", null)).toBe(false);
      expect(isBlockedNadacDescription("tablet", null)).toBe(false);
    });
  });
});

describe("NADAC NDC validation", () => {
  it.each(["1234", "123456789012", "12a45"])("refuses invalid supplied NDC %s even with a valid description", ndc => {
    expect(isValidNadacSearch("eliquis", ndc, rules)).toBe(false);
    expect(isValidNadacSearch("", ndc, rules)).toBe(false);
    expect(nadacTabTitle("eliquis", ndc, rules)).toBeNull();
  });

  it.each(["12345", "12345678901"])("accepts boundary NDC %s", ndc => {
    expect(isValidNadacSearch("", ndc, rules)).toBe(true);
    expect(isValidNadacSearch("eliquis", ndc, rules)).toBe(true);
  });

  it("checks the normalized length of undashed and dashed input", () => {
    expect(isValidNadacSearch("eliquis", toStoredNadacNdc("00001234"), rules)).toBe(false);
    expect(isValidNadacSearch("", toStoredNadacNdc("000012345"), rules)).toBe(true);
    expect(isValidNadacSearch("", toStoredNadacNdc("11788-037-60"), rules)).toBe(true);
    expect(isValidNadacSearch("", toStoredNadacNdc("00003-0893-21"), rules)).toBe(true);
  });
});
