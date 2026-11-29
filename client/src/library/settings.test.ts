import { describe, expect, it } from "vitest";
import { columnOverridesFromModel, columnVisibilityModel, DEFAULT_HIDDEN_COLUMNS, readColumnOverrides, RESULT_SELECTION_FIELD } from "./settings";

describe("column visibility overrides", () => {
  it("records both hiding a default column and showing an optional column", () => {
    const defaults = ["minPrice", "maxPrice"];
    const model = { minPrice: true, maxPrice: false, proprietaryName: false, latestPrice: true };
    const overrides = columnOverridesFromModel(defaults, model);
    expect(overrides).toEqual({ minPrice: true, proprietaryName: false });
    expect(columnVisibilityModel(defaults, overrides)).toEqual({ minPrice: true, maxPrice: false, proprietaryName: false });
  });

  it("handles Show all's empty model, Hide all, and Reset", () => {
    const defaults = ["minPrice", "maxPrice"];
    expect(columnOverridesFromModel(defaults, {})).toEqual({ minPrice: true, maxPrice: true });
    expect(columnOverridesFromModel(defaults, { latestPrice: false, minPrice: false, maxPrice: false }))
      .toEqual({ latestPrice: false });
    expect(columnOverridesFromModel(defaults, columnVisibilityModel(defaults, {}))).toEqual({});
  });

  it("hides Latest Price Date for choices saved before it was hidden by default", () => {
    const hidden = DEFAULT_HIDDEN_COLUMNS.nadac;
    expect(hidden).toContain("latestPriceDate");
    // Someone who had shown Min Price: only that was saved, so the new default applies.
    expect(columnVisibilityModel(hidden, { minPrice: true }).latestPriceDate).toBe(false);
    // Someone who had hidden the date: still hidden, and the next save drops the now-default choice.
    const model = columnVisibilityModel(hidden, { latestPriceDate: false });
    expect(model.latestPriceDate).toBe(false);
    expect(columnOverridesFromModel(hidden, model)).toEqual({});
  });

  it("applies FDA defaults while respecting saved visibility choices", () => {
    for (const table of ["fdaProduct", "fdaPackage"] as const) {
      const defaults = DEFAULT_HIDDEN_COLUMNS[table];
      expect(defaults).not.toContain("nonProprietaryName");
      expect(defaults).not.toContain("dosageFormName");
      expect(defaults).toEqual(expect.arrayContaining(["routeName", "labelerName"]));
      expect(columnVisibilityModel(defaults, { nonProprietaryName: false, routeName: true }))
        .toMatchObject({ nonProprietaryName: false, routeName: true, labelerName: false });
    }
  });

  it("never saves the selection checkbox from input or from a grid change", () => {
    expect(readColumnOverrides({ nadac: { [RESULT_SELECTION_FIELD]: false, latestPrice: false } }).nadac)
      .toEqual({ latestPrice: false });
    expect(columnOverridesFromModel([], { [RESULT_SELECTION_FIELD]: false, latestPrice: false }))
      .toEqual({ latestPrice: false });
  });
});
