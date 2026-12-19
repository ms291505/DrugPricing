import { useContext, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { useLastAsOfDate, useSearchRules } from "../../hooks/useAppInit.ts";
import { NadacOfferContext } from "../../Context/searchNavigation";
import { useNadacSearchContext } from "../../Context/nadacSearchContexts";
import { useNadacSearchQuery, type NadacResultView } from "../../hooks/useNadacSearchQuery.ts";
import useRenameAfterSearch, { useRestoreTitleAfterClear, useRetitleSearch } from "../../hooks/useRenameAfterSearch.ts";
import { toStoredNadacNdc } from "../../library/ndc.ts";
import { isBlockedNadacDescription, isValidNadacNdc, isValidNadacSearch, nadacTabTitle, nadacTabTitles } from "../../library/nadacSearch.ts";
import { blockedTermMessage } from "../../library/searchRules.ts";
import {
  clearNadacRefine, exclusionCount, nadacActiveFilterCount, NADAC_EXCLUSION_KEYS, resolveSearchDates, type BrandGeneric,
} from "../../library/searchCriteria.ts";
import { includeLabel } from "../../library/searchToasts.ts";
import SearchPanel, { ChoiceField, ExclusionSelect, type SearchPanelLayout } from "../SearchPanel";

const BRAND_GENERIC_OPTIONS: { value: BrandGeneric, label: string }[] = [
  { value: "all", label: "All" },
  { value: "brand", label: "Brand" },
  { value: "generic", label: "Generic" },
];

type Props = {
  /** The result as the page shows it: the lists' options and the hidden counts. */
  view: NadacResultView,
  /** Forces the panel's layout (default: by its width). */
  layout?: SearchPanelLayout,
  navigation?: ReactNode,
  standaloneAction?: ReactNode,
};

/**
 * The NADAC search panel. Description and NDC are a draft that Search applies; every other field,
 * Dates included, writes the applied criteria at once. Search is disabled while the draft is the
 * search on screen, so it lights up when there is something to run. The tab is named after its
 * search until the user names it (`useRenameAfterSearch`).
 */
export default function NadacSearchPanel({ view, layout, navigation, standaloneAction }: Props) {
  const { criteria, setCriteria, search, clearSearch, waiting } = useNadacSearchContext();
  const { isLoading, isError, refetch } = useNadacSearchQuery();
  const renameAfterSearch = useRenameAfterSearch();
  const restoreTitleAfterClear = useRestoreTitleAfterClear();
  // Null while app-init loads or after it failed: then the server decides.
  const rules = useSearchRules();

  // The requested window, as Dates shows it: suggestions follow it before a search runs.
  const { forDisplay: lastAsOfDate } = useLastAsOfDate();
  const suggestDates = useMemo(() => resolveSearchDates(criteria.dates, lastAsOfDate), [criteria.dates, lastAsOfDate]);

  const offer = useContext(NadacOfferContext);
  // A restored tab shows the search it re-ran. Its NDC is the stored (converted) form.
  const [draft, setDraft] = useState(() => ({
    ndcDescription: criteria.ndcDescription,
    ndc: criteria.ndc,
  }));
  const appliedOffer = useRef<typeof offer>(null);
  const applyHandoff = useEffectEvent((description: string) => {
    setDraft({ ndcDescription: description, ndc: "" });
    if (isValidNadacSearch(description, "", rules)) search({ ndcDescription: description, ndc: "" });
  });
  // Only an explicit handoff replaces the draft and runs a search.
  useEffect(() => {
    if (!offer || appliedOffer.current === offer) return;
    appliedOffer.current = offer;
    applyHandoff(offer.description);
  }, [offer]);
  const { ndcDescription, ndc } = draft;
  const setNdcDescription = (ndcDescription: string) => setDraft(prev => ({ ...prev, ndcDescription }));
  const setNdc = (ndc: string) => setDraft(prev => ({ ...prev, ndc }));

  // The server matches NDCs in NADAC's stored form, so convert what the user typed
  // ("00003089321", "0003-0893-21", "11788-037-60") before searching.
  const searchNdc = toStoredNadacNdc(ndc);
  const ndcError = ndc !== "" && !isValidNadacNdc(searchNdc, rules)
    ? "An NDC search needs 5 to 11 digits, not counting leading zeros."
    : undefined;

  // Trimmed, as the validity check and the tab title are: " eliquis" would miss descriptions
  // that start with ELIQUIS.
  const terms = { ndcDescription: ndcDescription.trim(), ndc: searchNdc };
  const changed = terms.ndcDescription !== criteria.ndcDescription || terms.ndc !== criteria.ndc;

  // The title the search on screen gave the tab, which the next search or a clear may replace.
  // It leaves out the generic-word rule, so a restored "tablet" tab still knows its title.
  const appliedTitle = nadacTabTitle(criteria.ndcDescription, criteria.ndc, rules);
  // Before the rules arrive, either title it could have given ("TAB" or "NDC 3089321").
  const appliedTitles = nadacTabTitles(criteria.ndcDescription, criteria.ndc, rules);

  // A search made before app-init answered was titled without the rules, which can change its
  // title: "tab" with an NDC is "TAB" without them, but they drop a description that short and
  // search the NDC alone. Retitle the tab once they arrive, unless the user has renamed it.
  const retitleSearch = useRetitleSearch();
  const hadRules = useRef(rules !== null);
  const onRulesArrive = useEffectEvent(() =>
    retitleSearch(nadacTabTitle(criteria.ndcDescription, criteria.ndc, null), appliedTitle));
  useEffect(() => {
    if (rules === null || hadRules.current) return;
    hadRules.current = true;
    onRulesArrive();
  }, [rules]);

  const handleSearch = () => {
    if (ndcError || !isValidNadacSearch(ndcDescription, searchNdc, rules)) return;
    // The search on screen failed: applying the same terms changes nothing, so run it again.
    if (!changed) return void refetch();
    renameAfterSearch(nadacTabTitle(ndcDescription, searchNdc, rules), appliedTitles);
    search(terms);
  };

  const handleClearSearch = () => {
    restoreTitleAfterClear(appliedTitles);
    setDraft({ ndcDescription: "", ndc: "" });
    clearSearch();
  };

  // Keep dashes: they say which segment of a 4-4-2, 5-3-2, or 5-4-1 code is short.
  const handleNdcChange = (text: string) => setNdc(text.replace(/[^\d-]/g, ""));

  return (
    <SearchPanel
      label="NADAC search"
      layout={layout}
      navigation={navigation}
      standaloneAction={standaloneAction}
      heading="Find a drug"
      description="Search NADAC prices by drug description or NDC."
      onSearch={handleSearch}
      canSearch={!ndcError && isValidNadacSearch(ndcDescription, searchNdc, rules) && (changed || isError)}
      busy={isLoading || waiting}
      onClearSearch={handleClearSearch}
      canClearSearch={criteria.ndcDescription !== "" || criteria.ndc !== "" || ndcDescription !== "" || ndc !== ""}
      terms={[
        {
          id: "ndcDescription", label: "Description", value: ndcDescription, onChange: setNdcDescription, flex: 2,
          // Why Search is disabled, once the description is long enough to search on.
          validate: text => isBlockedNadacDescription(text, rules) ? blockedTermMessage(text) : undefined,
          // Changing Dates or OTC changes what's suggested at once, with no fetch.
          suggest: { source: "nadac", includeOtc: criteria.includeOtc, dates: suggestDates },
        },
        { id: "ndc", label: "NDC", value: ndc, onChange: handleNdcChange, error: ndcError },
      ]}
      dates={criteria.dates}
      onDatesChange={dates => setCriteria(prev => ({ ...prev, dates }))}
      includes={[{
        key: "includeOtc",
        label: includeLabel("includeOtc"),
        checked: criteria.includeOtc,
        onChange: includeOtc => setCriteria(prev => ({ ...prev, includeOtc })),
        hiddenCount: view.hidden.byInclude.includeOtc ?? 0,
      }]}
      refine={
        <ChoiceField
          stacked
          label="Brand / generic"
          value={criteria.brandGeneric}
          options={BRAND_GENERIC_OPTIONS}
          onChange={brandGeneric => setCriteria(prev => ({ ...prev, brandGeneric }))}
        />
      }
      moreFilters={[
        {
          label: "Drug details",
          fields: [
            <ExclusionSelect
              key="drug"
              label="Drug"
              noun="drugs"
              options={view.options.excludedNdcDescriptions}
              excluded={criteria.excludedNdcDescriptions}
              onChange={excludedNdcDescriptions => setCriteria(prev => ({ ...prev, excludedNdcDescriptions }))}
            />,
          ],
        },
        {
          label: "Pricing",
          fields: [
            <ExclusionSelect
              key="unit"
              label="Pricing unit"
              noun="units"
              options={view.options.excludedUnits}
              excluded={criteria.excludedUnits}
              onChange={excludedUnits => setCriteria(prev => ({ ...prev, excludedUnits }))}
            />,
          ],
        },
      ]}
      moreFilterCount={exclusionCount(criteria, NADAC_EXCLUSION_KEYS)}
      canClear={nadacActiveFilterCount(criteria) > 0}
      onClear={() => setCriteria(clearNadacRefine)}
    />
  );
}
