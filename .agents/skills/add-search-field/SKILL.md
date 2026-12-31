---
name: add-search-field
description: Use when adding, changing, or reviewing a NADAC or FDA search field or filter in the client (a new filter, an Include box, a More filters list, Dates, Labeler picks, Price activity), or how Search, Clear search, or the refine and load logic in library/searchCriteria.ts behave.
---

# Add a search field

The user-visible contract is in [client/AGENTS.md](../../../client/AGENTS.md#search-behavior):
only the text terms wait for Search, and every other field applies at once. This skill is how a
field keeps that contract. The logic is in `client/src/library/searchCriteria.ts`, and the panel
is `Components/SearchPanel/`.

## Steps

1. **Decide whether it's a load field or a refine field.** A *load* field (text terms, FDA's
   Labeler picks, Dates) goes to the server unless what's loaded already holds it: `nextLoad` keeps
   the load when its `holds` says so (FDA's is `fdaLoadHolds`), and anything after a 422 refusal
   fetches. A new load field joins the type's `*Load`, which is also its query key
   (`searchQueryKey`). A *refine* field narrows the loaded result in the client (`refineNadac`,
   `refineFda`) and never fetches. Prefer refine when the loaded rows carry the value.
2. **Store exclusions, not selections.** A from-results list stores what the user unchecked, so a
   restored tab needs no reset when its data loads. A search for new terms clears the exclusions
   explicitly in `applyNadacSearch`/`applyFdaSearch` (they name values from the old result). A
   fixed refine field whose values don't come from a result (the Include boxes, brand/generic,
   FDA's Price activity) carries over to a new search instead.
3. **Offer what the page could show before exclusions.** A from-results list's options come from
   `nadacFilterOptions`/`fdaFilterOptions`, so it never lists a value an Include box hides. An
   Include box hides something by default and shows a "(N hidden)" count. When the filters hide
   every result, `hiddenResultsHint` makes the table say why and offer the fix; give it the new
   field's case.
4. **Place it in More filters** by concept (`FilterGroup`: Drug details, then Pricing). Its
   columns follow the fields and the panel's tier (`moreFiltersLayout`). The filter groups share a
   row and wrap when they don't fit. Don't add a prop that changes the panel's wording: a new
   arrangement is a new `SearchPanelLayout`.
5. **Make Clear search reset it** to a new tab's value (`clearSearch` in the search context, and
   `useSearchLoad`'s `clear`).
6. **Read tabs saved before the field existed.** The field is optional in the stored shape with a
   default (see the [`persisted-state`](../persisted-state/SKILL.md) skill), and tabs saved before
   criteria existed go through `legacyNadacCriteria`/`legacyFdaCriteria` in `persist.ts`.
7. **Keep the page's one read of its search.** `useNadacSearchPage` and `useFdaSearchPage` each
   read the context, run the query, and refine the result once, then pass it down: the refined
   rows, the dates shown, the from-results options, and the hidden counts. A field takes its value
   and setter from the `panel` group, never from the context. Chart provenance and colors read the
   loaded result, not the refined one.
8. **Pass the rules to validity checks.** `isValidFdaSearch`, `isValidNadacSearch`, and the load
   requests take `SearchRules | null` (from `useSearchRules` or `useLoadContext`; null when
   app-init failed, so the server decides). A new text term can pass a `validate(text)` callback
   to its field for the message it shows.

## Defaults that stay

- FDA always loads sample and no-price packages and hides them by default, and both pages hide
  OTC by default, each with an Include box.
- FDA's Strength list matches `strengthLabel` ("Not listed" when a product has none) and sorts by
  number (`compareStrength`).

## FDA specifics

- **Dates.** NADAC's server snaps both dates to loaded as-of dates. FDA's filters strictly, so the
  client widens its request (`widenToAsOfDates`) and snaps the same way (`fdaShownDates`). The snap
  reaches less than one week, since as-of dates are weekly. `nextLoad` keeps what's loaded when
  only the dates narrowed.
- **Labeler picks** only narrow a name search: a labeler alone is never a search (decided
  2026-11-27), so codes without a name get a 400, and a saved tab with only picks restores them
  without searching. Picks apply at once, like Dates (also 2026-11-27): `fdaLoadHolds` keeps a
  load whose codes hold the picks (none loaded holds every labeler), and `refineFda` filters it
  with `matchesLabelerCodes`, the server's `LIKE 'code-%'` rule. Anything else fetches, as does
  any change after a 422. Picks aren't a new search: exclusions stay and no result toast shows.
  Matching typed text against labeler groups stays in the browser (`library/labelers.ts`), and
  `normalizeLabeler` mirrors the server's `LabelerGroups.Normalize`: change both.
- **Price activity** is a fixed refine field, like the Include boxes, so a new search keeps it. It
  hides packages whose activity category (`PriceActivity.category`, what the row's label says) is
  excluded, never packages without prices or in two units, and always lists all five categories,
  so an exclusion carried to a result without that category stays visible. Activity is judged over
  the shown dates even when refining over every loaded date (`refineFda`'s `activityDates`), so
  charts get the packages the table shows. `refinePackage` skips the activity work while nothing
  is excluded and caches each package's category (`packageCategory`), since the page refines
  several times per change.

## Checks

- Unit tests in `client/src/library/`: `searchCriteria.test.ts` for the refine or load rule, the
  new-search clearing, Clear search, and `hiddenResultsHint`; `moreFilters.test.ts` if the layout
  changed; `persist.test.ts` for reading a tab saved without the field.
- `npm test` and `npm run lint` in `client/`.
- In the browser: change the field and confirm nothing fetches when it's a refine field, that a
  new search clears its exclusions (or keeps a fixed field), that Clear search resets it, and that
  a reload restores it. Starting servers from a worktree uses the
  [`worktree-servers`](../worktree-servers/SKILL.md) skill.
