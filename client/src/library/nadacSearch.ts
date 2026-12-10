import { isSearchableTerm, type SearchRules } from "./searchRules";

const DIGITS = /^[0-9]+$/;

/**
 * Checks the normalized stored form, matching the server's NDC rule. Without rules (app-init
 * failed) any digits pass, and the server decides.
 */
export const isValidNadacNdc = (storedNdc: string, rules: SearchRules | null) =>
  DIGITS.test(storedNdc)
  && (rules === null || (storedNdc.length >= rules.minNdcLength && storedNdc.length <= rules.maxNdcLength));

/**
 * Whether a description is long enough to search on: the server drops a shorter one. Without
 * rules, any description that isn't blank.
 */
export const meetsNadacDescriptionMinimum = (description: string, rules: SearchRules | null) =>
  description.trim().length >= (rules?.minNdcDescriptionLength ?? 1);

/**
 * Whether a description long enough to search on doesn't name a drug, so the server refuses the
 * search even with a valid NDC. False without rules.
 */
export const isBlockedNadacDescription = (description: string, rules: SearchRules | null) =>
  rules !== null && meetsNadacDescriptionMinimum(description, rules) && !isSearchableTerm(description, rules);

/**
 * A search needs a description or NDC of the minimum length, every supplied NDC must be valid,
 * and a description long enough to search must name a drug. Spaces around the description don't
 * count toward it. Without rules (app-init failed) the client applies no checks of its own.
 *
 * @param storedNdc - the NDC in NADAC's stored form (`toStoredNadacNdc`)
 */
export const isValidNadacSearch = (description: string, storedNdc: string, rules: SearchRules | null) =>
  (storedNdc === "" || isValidNadacNdc(storedNdc, rules))
  && !isBlockedNadacDescription(description, rules)
  && (meetsNadacDescriptionMinimum(description, rules) || isValidNadacNdc(storedNdc, rules));

/**
 * The title a NADAC tab takes from its search: the description when it is long enough to search
 * on (it wins when both fields are filled), otherwise the NDC in its stored form
 * ("NDC 3089321"). Null when neither is usable.
 *
 * It applies the lengths but deliberately not the generic-word rule: a tab restored with "tablet"
 * and titled "TABLET" must still recognize that title as the one its search gave it, so Clear
 * search and the next valid search replace it (`titleFollowsSearch`). The panel checks validity
 * before it renames.
 *
 * @param storedNdc - the NDC in NADAC's stored form (`toStoredNadacNdc`)
 */
/**
 * The titles a NADAC tab may have taken from its search (`nadacTabTitle`): the one title with
 * rules. Without them (app-init loading or failed), both the description's title and the NDC's,
 * since the tab may have been titled while the rules were known: a tab restored with "tab" and
 * NDC 3089321 is titled "NDC 3089321", but "TAB" without the rules.
 *
 * @param storedNdc - the NDC in NADAC's stored form (`toStoredNadacNdc`)
 */
export function nadacTabTitles(description: string, storedNdc: string, rules: SearchRules | null): string[] {
  const titles = rules !== null
    ? [nadacTabTitle(description, storedNdc, rules)]
    : [nadacTabTitle(description, storedNdc, null), nadacTabTitle("", storedNdc, null)];
  return [...new Set(titles.filter(title => title !== null))];
}

export function nadacTabTitle(description: string, storedNdc: string, rules: SearchRules | null): string | null {
  if (storedNdc !== "" && !isValidNadacNdc(storedNdc, rules)) return null;
  const trimmed = description.trim();
  if (meetsNadacDescriptionMinimum(trimmed, rules)) return trimmed.toUpperCase();
  if (storedNdc !== "") return `NDC ${storedNdc}`;
  return null;
}
