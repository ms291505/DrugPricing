import { isTooManyRows } from "./apiErrors";
import type { SearchAction } from "./searchAction";

/** What a search page says about its search, whichever of its parts are on screen. */
export type SearchFeedback = {
  /** A failed search, for `QueryErrorToast`. Null for a refusal, which has its own notice. */
  error: Error | null,
  /** Why the server refused the search as too large, for `TooManyRowsNotice`. */
  refusal: string | null,
  /** The search or clear that `found` belongs to, for `SearchResultToast`. */
  lastAction: SearchAction | null,
  /** The request on screen, for `SearchResultToast`: compared by identity, never read. */
  load: object | null,
  /** What the search found ("12 packages found"), once it succeeds. Null once a handoff is about to replace it. */
  found: string | null,
};

/** Splits a search's error: a refusal as too large stays on the page, and any other is a toast. */
export const splitSearchError = (error: Error | null): Pick<SearchFeedback, "error" | "refusal"> =>
  isTooManyRows(error) ? { error: null, refusal: error.message } : { error, refusal: null };
