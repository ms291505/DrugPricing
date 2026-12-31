/** Whether a page's search can be copied: none yet, not loaded (pending or failed), or loaded. */
export type SearchStatus = "idle" | "pending" | "ready";

/** @param load - the request the query fetches; null without a search */
export const searchStatus = (load: object | null, isSuccess: boolean): SearchStatus =>
  load === null ? "idle" : isSuccess ? "ready" : "pending";
