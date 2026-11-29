# Autocomplete for NADAC and FDA search (with misspelling suggestions)

## Context

Both search panels have plain text fields that need 5 exact characters before Search turns on,
and a typo ("eliqus", "ozempik") just returns nothing. Users don't know how NADAC words its
descriptions or which FDA brand and generic names have prices. The goal: as the user types,
suggest real values from the data, including likely corrections of misspellings, so searches
land.

Decided with the author:

- Fields: NADAC **Description**, FDA **Brand name** and FDA **Generic name**. All three are
  `TermField`s of `SearchPanel` already, so autocomplete only has to swap each for a
  `SuggestField`. No NDC, labeler, dosage form or route suggestions in this plan.
- Each field holds **one term**, as today. Several terms in one field ("or") is left out of
  this plan (decided 2026-11-29) and recorded in [future work](../future-work.md).
- Picking a suggestion **fills the field only**; the user still presses Search/Enter. Typed
  free text keeps working (the search stays a contains match).
- Misspellings return likely replacements, shown under a "Did you mean" group.
- **Matching runs in the browser**, as the Labeler field's does (decided 2026-11-29). The server
  sends each page's name list once, and nothing typed leaves the browser.
- **Only priced names are suggested.** Typed text still searches every listing, including
  FDA's "Results without prices".
- **On a phone, suggestions open in a full-screen picker, not a dropdown** (decided 2026-11-29),
  for the three new fields and the shipped Labeler field. Safari's keyboard takes about half the
  screen, so the dropdown flips above the field for a long list and stays below it for a short
  one. The picker never searches: Done (or the keyboard's done key) fills the field and closes,
  and the user taps Search on the panel. This is the phone-only interaction client/AGENTS.md
  asks a plan to give a reason for.
- **Safari's contacts AutoFill is turned off on every term field** (found 2026-11-29 on an
  iPhone, in the shipped Labeler field). It ships first, on its own.

### Revised 2026-11-29: matching moves to the browser

The previous draft matched on the server with pg_trgm: a materialized view of names, refreshed
by both ETL paths, and a `GET /api/suggestions?term=` called per keystroke. Since then the
Labeler field shipped with a matcher in the browser (`library/labelers.ts`), and
[docs/production.md](../production.md) documented the production path. What changed, and why:

- **Typed text stays in the browser.** The old endpoint put each typed prefix in a URL, which
  nginx, request logging and tracing record with the client's address and the time, and cached
  results under the term on the server. AGENTS.md's privacy rules keep search terms out of URLs
  and off the server; the Labeler field already meets them by matching locally.
- **No request per keystroke.** Cloudflare rate-limits the API and Bot Fight Mode is on
  (production guide), so debounced keystroke requests risk challenges for fast typists. A list
  fetched once per session sends one request per page.
- **Edit distance beats trigrams on short words.** The labeler work found `word_similarity`
  misses short-word typos ("pfeizer" → Pfizer) that the labeler matcher's per-word edit distance
  finds. The same matcher finds the drug cases (table below).
- **No view, migration or ETL change.** The lists are two cached queries (under a second on dev).
  That drops the materialized view, its unique and GIN indexes, both ETL refresh steps, and the
  question of which role owns the view on the Pi.
- **Priced names only.** All active FDA names are 5 to 6 times the priced lists' size and up to
  about 70 ms a keystroke to match on a Mac (table below), so they're left out. Someone who ticks
  "Results without prices" still searches by typed text.

Kept from the 2026-11-16 review: suggestions follow the page's Include boxes (OTC included) and
NADAC's search dates; the field fetches only once the user focuses it, so a restored tab sends
nothing; names shorter than the 5-character minimum are left out; and Brand and Generic name
suggest independently of each other's draft.

### Facts from the dev DB (2026-11-29) that shape the design

**List sizes.** Compact JSON with the fields below; "gzip" stands in for Cloudflare's Brotli.

| List | Names | Raw | Gzip |
| --- | --- | --- | --- |
| NADAC descriptions, with last as-of dates | 7,616 | 816 KB | 97 KB |
| FDA brand and generic names, priced | 3,471 + 2,073 | 361 KB | 54 KB |
| FDA brand names, all active (left out) | 37,183 | 3.6 MB | 575 KB |
| FDA generic names, all active (left out) | 15,834 | 2.0 MB | 413 KB |
| Labeler list (shipping today, for comparison) | 5,128 groups | 728 KB | 100 KB |

**Growth.** Dev's NADAC data runs from 2022-01 to 2026-11. New descriptions per year: 391
(2023), 1,314 (2024, a one-off jump), 425 (2025), 273 (2026 to November). Names priced in any one
year hold at about 6,500; the list grows only because `DrugPackages` keeps every name ever
priced. Ten more years is about 11 to 12K names, roughly 150 KB gzipped. The FDA lists don't
accumulate: the directory is a current snapshot, and its priced names grow with NADAC.

**Matching speed.** The labeler matcher, unchanged, on a Mac (expect 3 to 5 times slower on a
mid-range phone):

| List | Words indexed | Index build | Worst keystroke |
| --- | --- | --- | --- |
| NADAC | 3,286 | 34 ms | 8.5 ms |
| Brand, priced | 2,580 | 5 ms | 4.5 ms |
| Generic, priced | 1,440 | 3 ms | 4.1 ms |
| Brand, all active | 17,365 | 159 ms | 71 ms |
| Generic, all active | 9,411 | 85 ms | 72 ms |

Multi-word terms are the slowest ("atorvastatin calcuim", "metformin hcl 500"), because each
word scans the vocabulary. It found "eliqus" → ELIQUIS, "ozempik" → OZEMPIC/Ozempic,
"semaglutid" → semaglutide and "acetaminophen and codiene" → Acetaminophen and Codeine. Drug
names need their own rules where the labeler ones don't fit (Approach, step 2):

- Typed strengths break FDA matches: every typed word must match a word of the name, so
  "metformin hcl 500" finds no brand or generic name, which hold no strengths. NADAC
  descriptions do, and it found METFORMIN HCL 500 MG TABLET there.
- Long homeopathic mixes crowd in by fuzzy prefix in the full generic list ("eliq" matched a
  13-part Bartonella mix). Priced-only mostly avoids them; ranking should still prefer common,
  short names.
- NADAC lists brand descriptions, not generic names, for brand drugs: "semaglutid" finds
  nothing there, because NADAC lists OZEMPIC. That's correct, and Help should say so.

**Query cost.** NADAC's per-NDC last dates from a hash aggregate over `NadacPrices`
(`max("AsOfDate")`, and the same `FILTER (WHERE NOT "IsOtc")`) take 0.6 s on dev. The old
draft's `DISTINCT ON ("Ndc") … ORDER BY "AsOfDate" DESC` takes 11.8 s: don't use it. The FDA
names query takes 0.13 s. The Pi 4 is slower, so both are warmed at startup.

**Kept from the 2026-11-16 facts:**

- "OTC" follows each page's own rule. NADAC hides OTC per price row (`price.isOtc` in
  `library/searchCriteria.ts`), so a name's last Rx as-of date is the last date of any non-OTC
  row. FDA: a product is OTC when its `ProductTypeName` is `HUMAN OTC DRUG` (`isFdaProductOtc`).
- `NonProprietaryName` is a `text[]` split on `;`, but only 2 active products have more than one
  element: in practice it holds one name, often a combination ("acetaminophen and codeine
  phosphate"). Casing varies (19,557 spellings of 15,834 lower-case names).
- NADAC's server applies the dates, so a suggested name with no price in them returns an empty
  table that `hiddenResultsHint` can't explain (about one NADAC name in seven under the default
  12 months). NADAC suggestions therefore follow both ends of the search dates: a name is offered
  when its last as-of date is on or after the start and its first is on or before the end. The
  end matters for a custom window that ends in the past, which would otherwise suggest names
  first priced after it. A name priced before and after the window but not inside it still
  passes; that is rare enough to accept. FDA loads matching
  directory entries even when they have no price in the selected dates, and its hidden-results
  message explains an empty default view, so FDA suggestions use whether the listing has ever
  had a price.
- 17 priced brand names (YAZ, SOMA, AZOR, ONFI…) and one generic (urea) are shorter than the
  5-character search minimum, so Search would stay disabled after picking one. The lists leave
  them out; lowering the minimum is its own decision (future work).
- 4 Rx brand names are priced only through sample packages, which FDA hides by default
  ("Sample packages" box). The flags ignore that box. Picking one of those 4 lands on the
  hidden-results hint. Few enough to accept.
- `DrugPackages` keeps the first description each NDC was loaded with
  (`ON CONFLICT ("Ndc") DO NOTHING`). On dev, 234 NDCs carry a different latest description, and
  37 latest names (22 Rx) aren't contained in any `DrugPackages` name. Typed searches miss them
  today too. Suggestions follow what the search reads, so they offer the stored names. The fix
  has its own entry in future work, and the names list follows it with no change of its own.

### Production facts that shape the design

From [docs/production.md](../production.md) (verified by the owner 2026-11-29):

- **Cloudflare compresses API responses to the browser (Brotli), but nothing compresses the
  tunnel hop.** The API has no compression middleware and nginx gzips only HTML, so each fetch of
  the NADAC list crosses the tunnel at about 816 KB, like the 728 KB labeler list today. The
  future-work item "Response compression" (nginx `gzip_types application/json`) covers both;
  this plan doesn't depend on it.
- **API responses aren't cached at the edge** (`DYNAMIC`, no `Cache-Control`), so each new
  browser session fetches the lists from the Pi. The server's memory cache keeps that cheap.
  Don't add edge caching in this plan.
- **The data loads once a day** (cron at 06:00 Eastern, NADAC and FDA together), so the lists
  change at most daily: `CacheDuration.Reference` (one hour) on the server and a session-long
  cache in the browser, as the labeler list has.
- Requests for the lists carry no term, so journald, nginx and Cloudflare logs hold nothing
  about a search.

## Approach

### 1. Server: two name lists

Follow endpoint → service → repository, cache in the repository, as the labeler list does
(`FdaProductRepository.ListLabelerGroupsAsync`). Neither endpoint is a search, so neither takes
a term, a row count or a limit.

- **`GET nadac-prices/names`** → `{ data: NadacName[] }`, one row per `"NdcDescriptionLower"` in
  `DrugPackages` (what the search matches):
  - `Name`: a display form (`MIN("NdcDescription")`).
  - `NdcCount`: the name's NDCs, for ranking.
  - `FirstAsOfDate` and `LastAsOfDate`: the earliest and latest as-of dates of any of its NDCs'
    prices.
  - `FirstRxAsOfDate` and `LastRxAsOfDate`: the same over non-OTC rows; null when it has none.
  - The per-NDC dates come from one hash aggregate over `NadacPrices` (`GROUP BY "Ndc"`,
    `min` and `max("AsOfDate")`, and both again `FILTER (WHERE NOT "IsOtc")`), joined to
    `DrugPackages` on `"Ndc"`. Not `DISTINCT ON` (see Query cost). The 0.6 s timing was taken
    with `max` alone; time it again with the four aggregates.
  - `NadacRepository.ListNamesAsync`, raw SQL through `SqlQuery` like the labeler rows, cached
    under a new `CacheKeys.NadacNames` with `_cache.SetList` for `CacheDuration.Reference`.
- **`GET fda-products/names`** → `{ data: FdaName[] }`, one row per field and lower-cased,
  trimmed name, priced names only:
  - `Field`: `"brand"` (from `"ProprietaryName"`) or `"generic"` (from
    `unnest("NonProprietaryName")`).
  - `Name`: a display form (`MIN` of the trimmed original casing).
  - `ProductCount`: its active products, for ranking.
  - `HasRx`: `bool_or` of not OTC, over its priced products.
  - Priced means an active product with an active package whose `NdcPackageCodeStripped` is in
    `DrugPackages`, as the labeler query defines it. `"DelistedAt" IS NULL` on products and
    packages. Names shorter than 5 characters (the search minimum) are left out.
  - `FdaProductRepository.ListNamesAsync`, cached under `CacheKeys.FdaNames` the same way. One
    list for both fields, since both are on the FDA page.
- Thin service methods in `NadacService` and `FdaProductService`, and the routes in the existing
  `NadacPriceEndpoints` and `FdaProductEndpoints` beside `labelers`.
- `CacheWarmingService` warms both lists after the labeler groups. Together they add about 13,000
  rows to the 500,000-row cache `SizeLimit`.

### 2. Client: a shared matcher, and drug-name rules

- **`library/nameMatch.ts`** takes the general parts of `library/labelers.ts`: the word and
  join index, `osaDistance`, `wordCost`, `allowedEdits`, `PREFIX_COST`, and the tiers (a name
  starts with the term; a word of it does; it holds the term; a fuzzy match). It is generic over
  the entry type, with a `normalize` function, words to ignore in the term, a per-entry weight
  for ranking, and spellings per entry (labelers have several, drug names one).
  `library/labelers.ts` keeps `normalizeLabeler`, the corporate words, `offered`, `listedAs` and
  its types, and calls the shared matcher. This is a refactor of shipped code:
  `labelers.test.ts` must pass unchanged.
- **`library/drugNames.ts`** (pure, unit tested in `drugNames.test.ts`):
  - `normalizeDrugName`: lower case, punctuation as spaces except a decimal point between digits
    ("0.5") and `%`.
  - Words with a digit match only exactly, never by edit or prefix, so "10" never becomes "20".
  - For the FDA fields, typed words with a digit and unit words (`mg`, `mcg`, `ml`, `g`, `%`,
    `unit`, `units`) are ignored when the term has other words, so "metformin hcl 500" can
    suggest a metformin name. NADAC keeps them, since its descriptions hold strengths. The
    future-work item "Block searches for generic terms" plans a unit and strength word list of
    its own; whichever lands second uses the other's list.
  - Ranking inside a tier: cost, then weight (NADAC `ndcCount`, FDA `productCount`), then
    shorter, then alphabetical. Check it against the dev lists (the bench below) so long mixes
    don't outrank common names.
  - `offeredNadacName(name, { includeOtc, dates })`, where `dates` is the search's
    `DateWindow`: with `includeOtc` it reads `firstAsOfDate` and `lastAsOfDate`, without it the
    Rx pair (and a name with no Rx dates is never offered). Offered when the last date is on or
    after `dates.start` and the first is on or before `dates.end`; an open end skips its check.
    The API's date strings become `Date`s in `src/api/types.ts`, compared by `getTime()` against
    the window's numbers.
  - `offeredFdaName(name, { includeOtc })`: every name with `includeOtc`, else `hasRx`. "Results
    without prices" doesn't change suggestions, since only priced names are listed.
  - `MIN_SUGGEST_LENGTH = 3` (normalized), `MAX_SUGGESTIONS = 10`. Client only: the server has
    no suggest term to check, so nothing is duplicated.
- `src/api/types.ts` and the endpoint files: `getNadacNames(signal)` and `getFdaNames(signal)`.
- **Hooks**, modeled on `useFdaLabelers`: `useNadacNames(enabled)` and `useFdaNames(enabled)`,
  `staleTime` and `gcTime` `Infinity`, the indexes built once in `useMemo` (FDA: one per field).
  Speed is under 10 ms a keystroke for the priced lists on a Mac, so no Web Worker or debounce.
- **`Components/SearchPanel/SuggestField.tsx`** (beside `LabelerField`): MUI `Autocomplete`
  with `freeSolo`, so the page's draft string stays the source of truth and restored tabs and
  validation are unchanged.
  - **Controlled on both sides.** `inputValue`/`onInputChange` write the draft, and
    `value={null}` always. Left uncontrolled, MUI keeps the last pick after Clear search or a
    handoff, and when that kept value changes it rewrites the text to the option's label
    (reason `"reset"`). `onChange` writes a picked option's value to the draft. It also receives
    a plain string when Enter commits typed text (`"createOption"`), so it handles both.
  - `filterOptions={(x) => x}`, `groupBy` "Matches" (tiers 1–3) and "Did you mean" (tier 4), as
    `LabelerField` labels them. Options wrap rather than overflow.
  - **Enter.** `autoHighlight={false}`, so Enter submits what was typed unless the user arrowed
    onto a suggestion (unlike `LabelerField`, where a pick is required). MUI also highlights an
    option when the mouse rests on it, and Enter then picks that option instead of submitting.
    So the field records the last highlight's reason (`onHighlightChange`), and an Enter while
    the highlight came from the mouse sets `event.defaultMuiPrevented = true` in `onKeyDown`.
    That skips MUI's handling, and the form submits the typed text.
  - **Opens only when the user types** (`onInputChange` reason `"input"`). Every draft written by
    code leaves it closed: a restored tab, the FDA→NADAC handoff (`applyHandoff` in
    `NadacSearchPanel`), Clear search, and a `"reset"` from MUI.
  - It fetches its list on first focus (`used`, as `LabelerField` does). While the list loads,
    it shows the typed text without suggestions; if the list fails, it stays a plain text field,
    with no toast.
  - **It takes over the plain field's jobs.** It renders the same `TextField` the panel uses
    today, so both layouts' sizes carry over, and it forwards what `SearchPanel` gives the first
    term: `inputRef` (`firstTermRef`, which Clear search focuses from the keyboard) and
    `data-first-term` (which `TabCreator` and `PinnedItemCard` focus). Description and Brand
    name are both first terms. It also forwards `error` and `helperText`.
  - Follow the accessibility skill: MUI supplies the combobox ARIA, and a load failure needs no
    announcement since typing still works.
- **The phone picker** (`Components/SearchPanel/TermPicker.tsx`, shared by `SuggestField` and
  `LabelerField`), below `sm` by window width, as the global modal goes full screen. Not by the
  panel's width tier: a narrow workspace pane on a desktop has no on-screen keyboard and keeps
  the dropdown.
  - **On the panel**, the field is a button that looks like the field (its label, its value or
    Labeler's chips) with `aria-haspopup="dialog"`, so tapping it doesn't open the keyboard
    behind the dialog. It carries `data-first-term` and the first term's ref on a phone.
  - **The dialog** is full screen: the field's label as its title, a text box at the top, the
    matches filling the space down to the keyboard, and Cancel and Done. The same matcher and
    groups as the dropdown, and the same notes (Labeler's "Can't find a company?").
  - **The dialog edits a copy.** Done writes it to the panel's draft and closes; Cancel, Esc and
    browser Back close without writing, so the field is as it was when the dialog opened.
  - **It never searches.** The text box has `enterKeyHint="done"`, so the keyboard's key says
    "done", not "Go". MUI renders the dialog outside the panel's `<form>`, so the key can't
    submit it; keep it out of the form. After closing, the user taps Search, which lights up
    when the terms changed.
  - **Suggestion fields:** tapping a suggestion fills the field and closes. The done key keeps
    the typed text and closes, like Done.
  - **Labeler:** a pick adds a chip, shown at the top of the dialog, and clears the text, and the
    dialog stays open for another pick. The done key picks the top match when there is one and
    does nothing when there isn't, as Enter does in the dropdown. Done closes, discarding
    unpicked text as `clearOnBlur` does today. The code limit and its message work as in the
    dropdown.
  - **The keyboard must open with the dialog.** iOS opens it only when the input is focused
    within the tap. Render the dialog with no transition and focus the text box as it mounts
    (React flushes a click's state update before the event ends). If the keyboard still stays
    closed on a real iPhone, focus a hidden input inside the tap, then move focus to the text
    box. Check this first, before building the rest.
  - **Closing returns focus** to the button on the panel, which doesn't open the keyboard.
  - Follow the accessibility skill: a labeled dialog, 44px targets, and the status line for
    matches and notes as `LabelerField` has. On a phone, check that the list's end stays above
    the keyboard (size the dialog with `100dvh`), and that scrolling the list doesn't take focus
    from the text box, which would close the keyboard.
- **No contacts AutoFill** (`SearchPanel`, its own PR first). Safari ignores `autocomplete="off"`
  (which MUI already sets on the Labeler input) and offers contacts on the term fields: it reads
  "Brand name" and "Generic name" as a contact form, and Labeler probably as a company field.
  Put `search` in every term input's `name` and `id` (`search-labelers`,
  `search-proprietary-name`…), which Safari's AutoFill skips. This is the usual workaround, not
  yet confirmed on this app: check it on a real iPhone (the Simulator offers contacts only when a
  My Card contact is set). The picker's text box gets the same. Nothing in the client selects a
  field by its id or name (2026-11-29), so the rename changes only the attributes.

Panels:

- `SearchPanel` owns the term fields, which the pages pass as data (`TermField`). Give the
  `"text"` kind an optional `suggest`: `{ source: "nadac", includeOtc, dates }` or
  `{ source: "brand" | "generic", includeOtc }`. `SearchPanel` renders a `SuggestField` for a
  term that has one, in both layouts. The pages don't render fields or fetch the lists.
- `Components/NadacSearch/NadacSearchPanel.tsx`: Description gets
  `{ source: "nadac", includeOtc: criteria.includeOtc, dates }`, where `dates` is
  `resolveSearchDates(criteria.dates, lastAsOfDate)` (the dates the search would load, with
  `useLastAsOfDate().forDisplay`, as `DatesField` uses). Changing Dates or OTC changes what is
  suggested at once, with no fetch. The NDC field stays plain.
- `Components/FdaSearch/FdaSearchPanel.tsx`: Brand name (`brand`) and Generic name (`generic`),
  each with `includeOtc` from `criteria.includeOtc`. Each field suggests on its own; the other
  field's draft doesn't narrow it.
- Picking a suggestion writes the panel's draft, like typing, so Search lights up as it does for
  typed text. Standalone Search state is unchanged: the draft is the same string.

### 3. Docs

- AGENTS.md: the two names endpoints in the endpoint notes; widen the privacy bullet "Labeler
  names are matched in the browser" to the drug-name fields (`library/drugNames.ts`, the names
  endpoints).
- Update the published [Searching article](../../client/src/content/help/searching.md) with the
  suggestion and spelling-correction behavior, that NADAC lists a brand drug by its brand
  name, so a generic name may suggest nothing on the NADAC page, and that on a phone the
  suggestions open full screen and Done fills the field without searching.
- Update the [keyboard article](../../client/src/content/help/keyboard-and-screen-readers.md):
  in the suggestion fields, the arrow keys move through suggestions, Enter picks the highlighted
  one without searching, and Enter with none highlighted searches what was typed. In Labeler,
  Enter picks the top match.
- client/AGENTS.md, Search behavior: the phone picker and its reason (the keyboard covers half
  the screen), since it is a phone-only interaction.
- [Future work](../future-work.md): replace the autocomplete entry when it ships. Keep the short
  names question and the historical NADAC descriptions cleanup, and point the latter at the
  names list instead of a view.

## PRs

Feature branch off `dev`, PRs into `dev`:

1. No contacts AutoFill: the `search` names and ids in `SearchPanel`, checked on a real iPhone.
   Small, and it fixes the shipped Labeler field, so it can ship before the rest.
2. The shared matcher refactor (`nameMatch.ts`, labelers behavior unchanged) and the two server
   lists.
3. The phone picker (`TermPicker`) for `LabelerField`, so it's proven on shipped code before
   three more fields use it. Start with the keyboard-opens-with-the-dialog check.
4. `drugNames.ts`, the hooks, `SuggestField` (dropdown and picker), both panels, and the docs.

PRs 2 and 3 are independent; 4 needs both.

## Verification

- Server, from `server/` (the local :5250 server may not be watching, so check before trusting
  it to serve a server edit, or run a second instance on another port; from a worktree, use the
  `worktree-servers` skill):
  - `curl` both endpoints: row counts near the table (7,616 NADAC; 3,471 brand and 2,073
    generic, less the short names), no name under 5 characters, and SAIZEN 5 MG VIAL with a
    `lastAsOfDate` in 2024-10.
  - From the EF log, time both queries in psql with `EXPLAIN ANALYZE` (about 0.6 s and 0.13 s
    on dev).
  - Startup warms both lists before the first request.
- Client: `npm test` (`labelers.test.ts` unchanged and passing; `drugNames.test.ts` covering
  "eliqus" → ELIQUIS on NADAC, "ozempik" → Ozempic on brand, "semaglutid" → semaglutide on
  generic, "acetaminophen and codiene", "metformin hcl 500" on generic suggesting a metformin
  name, "10 mg" not matching a 20 MG description, and both `offered…` filters, NADAC's with an
  open window, an open start, and a custom window that ends before a name's first date),
  `npm run lint`, `npm run build`.
- Bench: time the matcher on the dev lists (each field's worst keystroke under 10 ms on a Mac)
  and once in Chrome with 4× CPU throttling.
- Browser, on the dev workspace at desktop width: type "eliqus" on a NADAC tab and see "Did you
  mean"; arrow + Enter fills the field without searching; Enter with no highlight submits the
  typed text, including with the mouse resting on a suggestion; NADAC Dates (a custom window
  ending in 2022 too) and OTC change what's suggested; FDA Brand and Generic suggest, and the
  OTC box changes what's suggested. Clear search and an FDA→NADAC handoff leave the list closed,
  and Clear search from the keyboard focuses Description. In the network panel, one names request
  per page per session and none per keystroke; reload a restored FDA tab and confirm no names
  request goes out until a field is focused. Check the compact layout in a narrow workspace pane
  too: it keeps the dropdown.
- Phone, first in Safari in the iOS Simulator, then on a real iPhone (`npm run dev:phone`,
  [phone testing](../phone-testing.md)), for Labeler, Description, Brand and Generic: tapping
  the field opens the picker with the keyboard up; the list stays above the keyboard, short or
  long; scrolling it keeps the keyboard; the keyboard's key says "done" and never searches; Cancel
  and Back leave the field as it was; Done fills it and Search lights up; Labeler takes several
  picks before Done. On the real iPhone, no contacts AutoFill on any term field, on the panel or
  in the picker.
- Production (the owner's checks after deploy; agents never access the Pi): time the first
  request to each names endpoint after the service restarts and an hour later, and check
  `journalctl -u drugpricing` for warming errors.
