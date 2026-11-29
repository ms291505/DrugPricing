import { MAX_NDC_LENGTH, MIN_NDC_DESCRIPTION_LENGTH, MIN_NDC_LENGTH } from "./constants";

/** Checks the normalized stored form, matching the server’s NDC rule. */
export const isValidNadacNdc = (storedNdc: string) =>
  /^[0-9]+$/.test(storedNdc) && storedNdc.length >= MIN_NDC_LENGTH && storedNdc.length <= MAX_NDC_LENGTH;

/**
 * A search needs a description or NDC of the minimum length, and every supplied NDC must be valid.
 * Spaces around the description don't count toward it.
 *
 * @param storedNdc - the NDC in NADAC's stored form (`toStoredNadacNdc`)
 */
export const isValidNadacSearch = (description: string, storedNdc: string) =>
  (storedNdc === "" || isValidNadacNdc(storedNdc)) &&
  (description.trim().length >= MIN_NDC_DESCRIPTION_LENGTH || isValidNadacNdc(storedNdc));

/**
 * The title a NADAC tab takes from its first search: the description when it is long enough to
 * search on (it wins when both fields are filled), otherwise the NDC in its stored form
 * ("NDC 3089321"). Null when the search isn't valid.
 *
 * @param storedNdc - the NDC in NADAC's stored form (`toStoredNadacNdc`)
 */
export function nadacTabTitle(description: string, storedNdc: string): string | null {
  if (!isValidNadacSearch(description, storedNdc)) return null;
  const trimmed = description.trim();
  if (trimmed.length >= MIN_NDC_DESCRIPTION_LENGTH) return trimmed.toUpperCase();
  if (storedNdc.length >= MIN_NDC_LENGTH) return `NDC ${storedNdc}`;
  return null;
}
