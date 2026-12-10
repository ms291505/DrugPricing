import { describe, expect, it } from "vitest";
import examples from "../../../shared/search-rule-examples.json";
import { nadacTabTitle } from "./nadacSearch";
import type { SearchRules } from "./searchRules";
import { defaultTitleFor, titleAfterClear, titleFollowsSearch } from "./tabType";

describe("a NADAC tab restored with a blocked term", () => {
  const rules: SearchRules = {
    minNdcDescriptionLength: 5,
    minNdcLength: 5,
    maxNdcLength: 11,
    minFdaNameLength: 5,
    genericWords: new Set(examples.genericWords),
    wholeWords: new Set(examples.wholeWords),
  };
  // The panel passes the applied criteria's title as the search title.
  const appliedTitle = nadacTabTitle("tablet", "", rules);
  const restored = { id: "a", type: "nadac", title: "TABLET" } as const;

  it("still titles the restored term, since the word rule isn't applied to titles", () => {
    expect(appliedTitle).toBe("TABLET");
  });

  it("follows the search, so a new valid search renames it", () => {
    expect(titleFollowsSearch(restored, appliedTitle)).toBe(true);
    expect(nadacTabTitle("metformin", "", rules)).toBe("METFORMIN");
  });

  it("gets its default title back on Clear search", () => {
    expect(titleAfterClear(restored, appliedTitle)).toBe(defaultTitleFor("nadac"));
  });

  it("keeps a title the user chose", () => {
    const named = { ...restored, title: "My list" };
    expect(titleFollowsSearch(named, appliedTitle)).toBe(false);
    expect(titleAfterClear(named, appliedTitle)).toBe("My list");
  });
});

describe("titleFollowsSearch", () => {
  it("follows while the title is the default or the on-screen search's", () => {
    expect(titleFollowsSearch({ id: "a", type: "fda", title: defaultTitleFor("fda") }, null)).toBe(true);
    expect(titleFollowsSearch({ id: "a", type: "fda", title: "ELIQUIS" }, "ELIQUIS")).toBe(true);
  });

  it("stops once the user names the tab", () => {
    expect(titleFollowsSearch({ id: "a", type: "fda", title: "Blood thinners" }, "ELIQUIS")).toBe(false);
  });
});

describe("titleAfterClear", () => {
  it("restores the default title the search replaced", () => {
    expect(titleAfterClear({ id: "a", type: "fda", title: "ELIQUIS" }, "ELIQUIS")).toBe(defaultTitleFor("fda"));
    expect(titleAfterClear({ id: "a", type: "nadac", title: "NDC 3089321" }, "NDC 3089321")).toBe(defaultTitleFor("nadac"));
  });

  it("keeps a title the user chose", () => {
    expect(titleAfterClear({ id: "a", type: "fda", title: "Blood thinners" }, "ELIQUIS")).toBe("Blood thinners");
  });

  it("keeps the title when the search had none to give", () => {
    expect(titleAfterClear({ id: "a", type: "nadac", title: "New NADAC Search" }, null)).toBe("New NADAC Search");
  });
});
