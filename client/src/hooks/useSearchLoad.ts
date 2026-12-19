import { useCallback, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isTooManyRows } from "../library/apiErrors";
import type { DateWindow } from "../library/dates";
import { nextLoad, type LoadContext } from "../library/searchCriteria";
import { searchQueryKey } from "../library/searchQueryKey";
import type { SearchSource } from "../library/types";
import { useLoadContext } from "./useAppInit";

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A search tab's applied criteria and what they load. Both search contexts use it.
 *
 * @param initial - the criteria restored from storage, or a new tab's defaults
 * @param loadRequest - the type's `*LoadRequest`; module-level, so it's stable
 * @param applySearch - the type's `apply*Search`; module-level, so it's stable
 * @param source - whose query fetches the load (`searchQueryKey`)
 * @param holds - whether a load holds a request (`nextLoad`); module-level, so it's stable
 * @returns
 * - `criteria`, the applied criteria. Every field but the text terms is written with
 *   `setCriteria` and applies at once, Dates included; the terms change only through `search`.
 * - `requested`, the request the criteria ask for. Its dates are the window the result is clipped
 *   to. Null without a search, and until app-init settles (its date presets count back from the
 *   last as-of date, and its rules decide whether the terms are a search: a tab restored with
 *   "tablet" doesn't search once they arrive).
 * - `load`, the request the query fetches: `requested`, or a wider load that already holds it
 *   (`nextLoad`), so narrowing the dates doesn't fetch, unless the server refused that load as
 *   too large. It is set before any response arrives.
 * - `lastSearch`, what the user's last Search asked for: the key for the result toasts
 *   (`useNewSearchResult`). Null until then, so a restored tab's re-run doesn't count as a new
 *   result, and neither does a change of dates.
 * - `waiting`, true while a Search waits for app-init.
 * - `clear`, Clear search: the criteria become `empty` (a new tab's), so nothing loads, and the
 *   next Search counts as new even for the same terms.
 */
export default function useSearchLoad<C, F, L extends { dates: DateWindow }>(
  initial: C,
  loadRequest: (criteria: C, context: LoadContext) => L | null,
  applySearch: (applied: C, fields: F) => C,
  source: SearchSource,
  holds?: (load: L, requested: L) => boolean,
) {
  const loadContext = useLoadContext();
  const [criteria, setCriteria] = useState(initial);
  const [lastSearch, setLastSearch] = useState<L | null>(null);
  // A Search pressed before app-init settled: it runs, as the user's, once it has.
  const [waiting, setWaiting] = useState(false);

  // Kept as state, and replaced only when its value changes, so a refine change (which makes new
  // criteria) doesn't make a new request object for every consumer.
  const fresh = loadContext === null ? null : loadRequest(criteria, loadContext);
  const [requested, setRequested] = useState(fresh);
  if (!sameValue(requested, fresh)) setRequested(fresh);

  // Follows `requested`, keeping a load that already holds it. A load refused as too large holds
  // nothing; the query state is read by subscription, so shortening the Dates while it's still
  // in flight also fetches once the refusal arrives.
  const [held, setHeld] = useState(requested);
  const queryCache = useQueryClient().getQueryCache();
  const heldRefused = useSyncExternalStore(
    useCallback(onChange => queryCache.subscribe(onChange), [queryCache]),
    () => held !== null && isTooManyRows(queryCache.find({ queryKey: searchQueryKey(source, held), exact: true })?.state.error),
  );
  const load = nextLoad(held, requested, heldRefused, holds);
  if (load !== held) setHeld(load);

  if (waiting && loadContext !== null) {
    setWaiting(false);
    setLastSearch(fresh);
  }

  const search = useCallback((fields: F) => {
    const next = applySearch(criteria, fields);
    setCriteria(next);
    if (loadContext === null) {
      // Nothing to resolve presets against yet: `requested` follows. Any date, and no rules,
      // tell whether there are terms at all; the rules decide once app-init answers.
      setWaiting(loadRequest(next, { lastAsOfDate: 0, rules: null }) !== null);
      return;
    }
    setLastSearch(loadRequest(next, loadContext));
  }, [applySearch, criteria, loadContext, loadRequest]);

  const clear = useCallback((empty: C) => {
    setCriteria(empty);
    setLastSearch(null);
    setWaiting(false);
  }, []);

  return { criteria, setCriteria, search, clear, requested, load, lastSearch, waiting };
}
