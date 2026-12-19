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
 * @returns `draftUpdate`, the terms for the mounted panel or the next one to mount, and
 *   `onDraftUpdated`, which the panel calls once it has them
 */
export default function useNadacOffer(search: (terms: NadacTerms) => number, lastAction: SearchAction | null) {
  const offer = useContext(NadacOfferContext);
  // Null while app-init loads or after it failed: then the server decides.
  const rules = useSearchRules();
  const lastActionId = lastAction?.id ?? null;
  const [pending, setPending] = useState<{ terms: NadacTerms, actionId: number | null } | null>(null);

  const applyOffer = useEffectEvent(({ description }: NadacOffer) => {
    const terms: NadacTerms = { ndcDescription: description, ndc: "" };
    setPending({ terms, actionId: isValidNadacSearch(description, "", rules) ? search(terms) : lastActionId });
  });
  // By identity: a new offer with the same text is a new handoff.
  const appliedOffer = useRef<NadacOffer | null>(null);
  useEffect(() => {
    if (!offer || appliedOffer.current === offer) return;
    appliedOffer.current = offer;
    applyOffer(offer);
  }, [offer]);

  return {
    draftUpdate: pending?.actionId === lastActionId ? pending.terms : null,
    onDraftUpdated: useCallback(() => setPending(null), []),
  };
}
