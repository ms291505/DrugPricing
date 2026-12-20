/**
 * The last thing the user did to a page's search: ran one (the Search button, or a handoff from
 * FDA), or cleared it. Restoring a tab, changing the dates or filters, and running a failed search
 * again aren't actions. Each gets a new `id`, unique within its search provider, so running the
 * same terms again is a new action. It lives in memory only: never in a query key or storage.
 */
export type SearchAction = { id: number, kind: "search" | "clear" };
