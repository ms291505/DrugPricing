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
| Labeler list (shipping today, for comparison) | 5,128 groups | 726 KB | 100 KB |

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
  12 months). NADAC suggestions therefore follow the search's start date. FDA loads matching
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
  - `LastAsOfDate`: the latest as-of date of any of its NDCs' prices.
  - `LastRxAsOfDate`: the same over non-OTC rows; null when it has none.
  - The per-NDC dates come from one hash aggregate over `NadacPrices`
    (`GROUP BY "Ndc"`, `max("AsOfDate")`, `max("AsOfDate") FILTER (WHERE NOT "IsOtc")`), joined
    to `DrugPackages` on `"Ndc"`. Not `DISTINCT ON` (see Query cost).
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
    suggest a metformin name. NADAC keeps them, since its descriptions hold strengths.
  - Ranking inside a tier: cost, then weight (NADAC `ndcCount`, FDA `productCount`), then
    shorter, then alphabetical. Check it against the dev lists (the bench below) so long mixes
    don't outrank common names.
  - `offeredNadacName(name, { includeOtc, since })`: with `includeOtc`, `lastAsOfDate >= since`;
    without it, `lastRxAsOfDate >= since`; with no `since` (an open start), any date, or a
    non-null `lastRxAsOfDate` without `includeOtc`.
  - `offeredFdaName(name, { includeOtc })`: every name with `includeOtc`, else `hasRx`. "Results
    without prices" doesn't change suggestions, since only priced names are listed.
  - `MIN_SUGGEST_LENGTH = 3` (normalized), `MAX_SUGGESTIONS = 10`. Client only: the server has
    no suggest term to check, so nothing is duplicated.
- `src/api/types.ts` and the endpoint files: `getNadacNames(signal)` and `getFdaNames(signal)`.
- **Hooks**, modeled on `useFdaLabelers`: `useNadacNames(enabled)` and `useFdaNames(enabled)`,
  `staleTime` and `gcTime` `Infinity`, the indexes built once in `useMemo` (FDA: one per field).
  Speed is under 10 ms a keystroke for the priced lists on a Mac, so no Web Worker or debounce.
- **`Components/SearchPanel/SuggestField.tsx`** (beside `LabelerField`): MUI `Autocomplete`
  with `freeSolo` and controlled `inputValue`/`onInputChange`, so the page's draft string stays
  the source of truth and restored tabs and validation are unchanged. `onChange` writes a
  picked option's value to the draft too. `filterOptions={(x) => x}`, `groupBy` "Matches"
  (tiers 1–3) and "Did you mean" (tier 4), as `LabelerField` labels them. `autoHighlight={false}`
  so Enter submits what was typed unless the user arrowed onto a suggestion (unlike
  `LabelerField`, where a pick is required). It fetches its list on first focus (`used`, as
  `LabelerField` does) and opens only after the user types, never for a restored value. While
  the list loads, it shows the typed text without suggestions; if the list fails, it stays a
  plain text field, with no toast. Options wrap rather than overflow. It renders the same
  `TextField` the panel uses today, so both layouts' sizes carry over. Follow the accessibility
  skill: MUI supplies the combobox ARIA, and a load failure needs no announcement since typing
  still works.

Panels:

- `SearchPanel` owns the term fields, which the pages pass as data (`TermField`). Give the
  `"text"` kind an optional `suggest`: `{ source: "nadac", includeOtc, since }` or
  `{ source: "brand" | "generic", includeOtc }`. `SearchPanel` renders a `SuggestField` for a
  term that has one, in both layouts. The pages don't render fields or fetch the lists.
- `Components/NadacSearch/NadacSearchPanel.tsx`: Description gets
  `{ source: "nadac", includeOtc: criteria.includeOtc, since }`, where `since` is the start of
  `resolveSearchDates(criteria.dates, lastAsOfDate)` (the dates the search would load; app-init's
  last as-of date, as `DatesField` uses). Changing Dates or OTC changes what is suggested at once,
  with no fetch. The NDC field stays plain.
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
  suggestion and spelling-correction behavior, and that NADAC lists a brand drug by its brand
  name, so a generic name may suggest nothing on the NADAC page.
- [Future work](../future-work.md): replace the autocomplete entry when it ships. Keep the short
  names question and the historical NADAC descriptions cleanup, and point the latter at the
  names list instead of a view.

## PRs

Feature branch off `dev`, PRs into `dev`:

1. The shared matcher refactor (`nameMatch.ts`, labelers behavior unchanged) and the two server
   lists.
2. `drugNames.ts`, the hooks, `SuggestField`, both panels, and the docs.

One PR is fine if it stays reviewable.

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
  name, "10 mg" not matching a 20 MG description, and both `offered…` filters with and without
  `since`), `npm run lint`, `npm run build`.
- Bench: time the matcher on the dev lists (each field's worst keystroke under 10 ms on a Mac)
  and once in Chrome with 4× CPU throttling.
- Browser, on the dev workspace (desktop and about 390px wide): type "eliqus" on a NADAC tab and
  see "Did you mean"; arrow + Enter fills the field without searching; Enter with no highlight
  submits the typed text; NADAC Dates and OTC change what's suggested; FDA Brand and Generic
  suggest, and the OTC box changes what's suggested. In the network panel, one names request per
  page per session and none per keystroke; reload a restored FDA tab and confirm no names
  request goes out until a field is focused. Check the compact layout in a workspace tab too.
- Production (the owner's checks after deploy; agents never access the Pi): time the first
  request to each names endpoint after the service restarts and an hour later, and check
  `journalctl -u drugpricing` for warming errors.
