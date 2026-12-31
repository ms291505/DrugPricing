import { useEffect, useEffectEvent, useRef } from "react";
import { useSearchRules } from "../../hooks/useAppInit";
import { useRetitleSearch } from "../../hooks/useRenameAfterSearch";
import { nadacTabTitle } from "../../library/nadacSearch";
import type { NadacCriteria } from "../../library/searchCriteria";

/**
 * Retitles the tab once the search rules arrive, unless the user has renamed it. A search made
 * before app-init answered was titled without them, and they can change its title: "tab" with an
 * NDC is "TAB" without them, but they drop a description that short and search the NDC alone.
 *
 * Renders nothing. It's a component of its own so that the page can keep it mounted without the
 * panel, and only it re-renders with the tab list that `useRetitleSearch` reads.
 */
export default function NadacTitleCorrection({ criteria }: { criteria: NadacCriteria }) {
  const rules = useSearchRules();
  const retitleSearch = useRetitleSearch();
  const hadRules = useRef(rules !== null);
  const onRulesArrive = useEffectEvent(() =>
    retitleSearch(nadacTabTitle(criteria.ndcDescription, criteria.ndc, null), nadacTabTitle(criteria.ndcDescription, criteria.ndc, rules)));
  useEffect(() => {
    if (rules === null || hadRules.current) return;
    hadRules.current = true;
    onRulesArrive();
  }, [rules]);
  return null;
}
