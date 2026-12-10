import { inWindow, type DateWindow } from "./dates";
import { isValidNadacSearch } from "./nadacSearch";
import type { FdaTerms } from "./searchCriteria";
import type { SearchRules } from "./searchRules";
import type { FdaProductSearchResult } from "./types";

/** NADAC matches one contiguous description: prefer a brand NADAC can search on, then such a
 * generic name; a short or blocked name is skipped. If neither is valid, carry one draft term for
 * the user to extend without running it. A labeler has no NADAC field, so a name plus a labeler
 * hands off the name only.
 */
export function nadacHandoffTerm(
  terms: Pick<FdaTerms, "proprietaryName" | "nonProprietaryName">, rules: SearchRules | null,
): string {
  const brand = terms.proprietaryName.trim();
  const generic = terms.nonProprietaryName.trim();
  return [brand, generic].find(term => isValidNadacSearch(term, "", rules)) ?? (brand || generic);
}

/** Use the loaded result before exclusions, within the page's already-snapped date window. */
export function fdaHasPricesInWindow(result: FdaProductSearchResult, dates: DateWindow): boolean {
  return result.products.some(product => product.fdaPackageDetails.some(pkg =>
    pkg.nadacPrices.some(price => inWindow(price.asOfDate.getTime(), dates))));
}
