import { useEffect, useId, useRef } from "react";
import toast from "react-hot-toast";
import { usePageVisible } from "../../Context/pageVisibility";
import type { SearchAction } from "../../library/searchAction";

type Props = {
  /** The user's last Search or Clear search. Null, as after a restore, announces nothing. */
  action: SearchAction | null,
  /** The request on screen. A new object is a new request. */
  load: object | null,
  /** Whether `load` failed, or was refused as too large. */
  failed: boolean,
  /** What the search on screen found; null until it succeeds, and while it's loading again. */
  message: string | null,
}

/**
 * Announces each search the user runs once, when it succeeds, even from the cache. A change of
 * dates or filters isn't a new action, so it's never announced, whether or not it fetches: once an
 * action's request fails, only that same request run again can still announce it.
 *
 * The toast shows only while the page is on screen: a result that comes back while it's hidden
 * waits until it's shown. Hiding the page takes the toast down for good: unlike an error
 * (`QueryErrorToast`), a result is news only once. So does Clear search, and a result still
 * waiting is never announced. The page keeps this mounted, or a remount would announce it again.
 */
export default function SearchResultToast({ action, load, failed, message }: Props) {
  const visible = usePageVisible();
  const id = useId();
  // The last action that has nothing more to announce.
  const announcedId = useRef<number | null>(null);
  const failure = useRef<{ actionId: number, load: object | null } | null>(null);

  useEffect(() => {
    if (action?.kind === "clear") toast.dismiss(id);
  }, [action, id]);

  // Before the announcement below, so a cached result for the changed dates is silent too.
  useEffect(() => {
    if (!action) return;
    if (failure.current?.actionId === action.id) {
      if (failure.current.load !== load) announcedId.current = action.id;
    } else if (failed) {
      failure.current = { actionId: action.id, load };
    }
  }, [action, load, failed]);

  useEffect(() => {
    if (!visible || action?.kind !== "search" || !message || announcedId.current === action.id) return;
    announcedId.current = action.id;
    toast.success(message, { id });
  }, [visible, action, message, id]);

  // Down when the page is hidden, or unmounts.
  useEffect(() => visible ? () => toast.dismiss(id) : undefined, [visible, id]);

  return null;
}
