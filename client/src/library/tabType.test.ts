import { describe, expect, it } from "vitest";
import examples from "../../../shared/search-rule-examples.json";
import { nadacTabTitle, nadacTabTitles } from "./nadacSearch";
import type { SearchRules } from "./searchRules";
import { defaultTitleFor, titleAfterClear, titleAfterSearchTitleChange, titleFollowsSearch } from "./tabType";

const rules: SearchRules = {
  minNdcDescriptionLength: 5,
  minNdcLength: 5,
  maxNdcLength: 11,
  minFdaNameLength: 5,
  genericWords: new Set(examples.genericWords),
  wholeWords: new Set(examples.wholeWords),
};

describe("a NADAC tab restored with a blocked term", () => {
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

describe("a NADAC search made before the rules arrived", () => {
  // "tab" with an NDC: without rules the description names the tab, but the rules drop it.
  const provisional = nadacTabTitle("tab", "3089321", null);
  const appliedTitle = nadacTabTitle("tab", "3089321", rules);
  const searched = { id: "a", type: "nadac", title: "TAB" } as const;

  it("is titled differently once the rules arrive", () => {
    expect(provisional).toBe("TAB");
    expect(appliedTitle).toBe("NDC 3089321");
  });

  it("takes the title the rules give, so Clear search and the next search still follow it", () => {
    const retitled = { ...searched, title: titleAfterSearchTitleChange(searched, provisional, appliedTitle) };
    expect(retitled.title).toBe("NDC 3089321");
    expect(titleAfterClear(retitled, appliedTitle)).toBe(defaultTitleFor("nadac"));
    expect(titleFollowsSearch(retitled, appliedTitle)).toBe(true);
  });

  it("gets its default title when the rules leave it no search", () => {
    const tab = { ...searched, title: "ABC" };
    expect(titleAfterSearchTitleChange(tab, nadacTabTitle("abc", "", null), nadacTabTitle("abc", "", rules)))
      .toBe(defaultTitleFor("nadac"));
  });

  it("keeps a title the user chose", () => {
    expect(titleAfterSearchTitleChange({ ...searched, title: "My list" }, provisional, appliedTitle)).toBe("My list");
  });
});

describe("a NADAC tab restored and cleared before the rules arrive", () => {
  // Titled "NDC 3089321" while the rules were known, then restored before app-init answered.
  const restored = { id: "a", type: "nadac", title: "NDC 3089321" } as const;
  const pendingTitles = nadacTabTitles("tab", "3089321", null);

  it("counts either title the search could have given", () => {
    expect(pendingTitles).toEqual(["TAB", "NDC 3089321"]);
  });

  it("gets its default title back on Clear search, so the next search renames it", () => {
    const cleared = { ...restored, title: titleAfterClear(restored, pendingTitles) };
    expect(cleared.title).toBe(defaultTitleFor("nadac"));
    expect(titleFollowsSearch(cleared, nadacTabTitles("", "", null))).toBe(true);
  });

  it("keeps a title the user chose", () => {
    expect(titleAfterClear({ ...restored, title: "My list" }, pendingTitles)).toBe("My list");
  });

  it("has one title once the rules are known", () => {
    expect(nadacTabTitles("tab", "3089321", rules)).toEqual(["NDC 3089321"]);
    expect(nadacTabTitles("", "", rules)).toEqual([]);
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
