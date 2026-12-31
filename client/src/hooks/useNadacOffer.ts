import { useCallback, useContext, useEffect, useEffectEvent, useRef, useState } from "react";
import { NadacOfferContext, type NadacOffer } from "../Context/searchNavigation";
import { isValidNadacSearch } from "../library/nadacSearch";
import type { SearchAction } from "../library/searchAction";
import type { NadacTerms } from "../library/searchCriteria";
import { useSearchRules } from "./useAppInit";

/**
 * Takes the host's FDA to NADAC handoff (`NadacOfferContext`): runs each offer once, if its terms
 * are a search, and holds them for the panel's draft. The page calls it, not the panel, so an
 * offer runs whether or not the panel is on screen.
 *
 * @param search - the page's search
 * @param lastAction - the page's last action: a later search or clear drops terms the panel
 *   hasn't taken yet
 * @param isError - whether the request on screen failed
 * @param refetch - sends the request on screen again
 * @returns `draftUpdate`, the terms for the mounted panel or the next one to mount;
 *   `onDraftUpdated`, which the panel calls once it has them; and `incoming`, true in the render
 *   that receives an offer it's about to run, while the page still shows the search before it
 */
export default function useNadacOffer({ search, lastAction, isError, refetch }: {
  search: (terms: NadacTerms) => number,
  lastAction: SearchAction | null,
  isError: boolean,
  refetch: () => unknown,
}) {
  const offer = useContext(NadacOfferContext);
  // Null while app-init loads or after it failed: then the server decides.
  const rules = useSearchRules();
  const lastActionId = lastAction?.id ?? null;
  const [pending, setPending] = useState<{ terms: NadacTerms, actionId: number | null } | null>(null);

  const isSearch = ({ description }: NadacOffer) => isValidNadacSearch(description, "", rules);
  // By identity: a new offer with the same text is a new handoff. The ref keeps it to one run, and
  // the state tells the render.
  const appliedOffer = useRef<NadacOffer | null>(null);
  const [lastOffer, setLastOffer] = useState<NadacOffer | null>(null);
  const offeredActionId = useRef<number | null>(null);
  const applyOffer = useEffectEvent((offer: NadacOffer) => {
    const terms: NadacTerms = { ndcDescription: offer.description, ndc: "" };
    const actionId = isSearch(offer) ? search(terms) : null;
    offeredActionId.current = actionId;
    setLastOffer(offer);
    setPending({ terms, actionId: actionId ?? lastActionId });
  });
  useEffect(() => {
    if (!offer || appliedOffer.current === offer) return;
    appliedOffer.current = offer;
    applyOffer(offer);
  }, [offer]);

  // Once the offer's search is on screen: a request that had already failed is the same one as
  // before, which the query won't send again by itself. A new or successful one is left alone.
  const retryFailed = useEffectEvent(() => {
    if (isError) void refetch();
  });
  useEffect(() => {
    if (lastActionId === null || offeredActionId.current !== lastActionId) return;
    offeredActionId.current = null;
    retryFailed();
  }, [lastActionId]);

  return {
    incoming: offer !== null && offer !== lastOffer && isSearch(offer),
    draftUpdate: pending?.actionId === lastActionId ? pending.terms : null,
    onDraftUpdated: useCallback(() => setPending(null), []),
  };
}
