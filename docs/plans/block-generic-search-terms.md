# Block searches for generic terms

Plan for the backlog item “Block searches for generic terms like "tablet"” in [future-work.md](../future-work.md). One PR to `dev` covering the server, client, Help, and guides. Skills: `add-server-search` (the validation and the names lists), `add-search-field` (when Search is enabled and when a load runs), `persisted-state` (restoring a saved tab), and `accessibility` (the field message).

## What changes

A text search must name a drug. A term is searchable only if at least one of its words is not a generic word. “tablet”, “oral tablet”, “10 mg tablet”, and “eye drops” are blocked, while “metformin tablet”, “sodium chloride”, and “allergy relief” are allowed. The server owns the rule and serves it from `/api/app-init` with the length minimums. The client applies the same rule to disable Search and explain why, and the server refuses a blocked term with a 400.

## Measured on dev (2026-12-10)

- FDA dosage-form and route names, split into words, give 169 distinct words. The most common NADAC description words in that set are “tablet” (18,829 NDCs), “capsule” (4,417), “cream” (903), “patch” (629), “solution” (475), and “drops” (442).
- The most common NADAC description words outside the FDA set are mostly drug names, abbreviations, salts, and OTC labels. Abbreviations include “tab” (4,894), “cap” (1,360), “susp”, “soln”, “odt”, “chew”, “caplet”, “packet”, and “vial”. Salt suffixes include “hcl” (4,719), “succ”, “fumarate”, “mesylate”, “tartrate”, and “maleate”. Units include “mcg” (1,476), “meq”, and “unit”. OTC labels include “relief” (388), “allergy” (327), “pain” (268), “child”, “day”, and “gnp”, a store brand. “sodium” (584), “potassium” (456), and “calcium” (285) are drug words and must stay searchable.
- **OTC label words narrow a search; form and route words don't.** A contains search on NADAC descriptions:

  | Term | Packages | Different drugs |
  |---|---|---|
  | eye drops | 357 | 75 |
  | nasal spray | 106 | 27 |
  | allergy relief | 108 | 13 |
  | pain relief | 85 | 13 |
  | gas relief | 35 | 1 |
  | allergy relief 10 mg | 15 | 1 |

  “allergy relief” is a real store-brand category, and adding a strength lands on one drug. “eye drops” and “nasal spray” are a route and a form, like “oral tablet”. Counting words doesn't separate the two kinds: “10 mg tablet” and “film coated tablet” have several words and are still generic. So the rule keeps OTC label words such as “allergy”, “relief”, and “pain” searchable (decision 2).
- **What the rule makes unreachable by name.** With the FDA words plus the draft fixed list (below), 11 of 42,603 NADAC packages have a description made only of generic words: “EYE DROPS”, “EYE DROPS 0.05%”, “NASAL SPRAY 0.05%”, “NASAL SPRAY 1%”, “EAR DROPS 6.5%”, and “ENEMA”. They remain searchable by NDC, or by their generic name in FDA search. FDA brand names made only of generic words, such as “EAR DROPS”, “NASAL SPRAY”, and “MOUTHWASH”, are likewise blocked; rerun the FDA query below for the final count.
- **FDA Brand name accepts broad OTC terms.** “pain relief” matches 1,202 FDA products (274 generic names) and “allergy relief” 622. This rule doesn't block them. `SearchLimits.MaxRows` (200,000 rows) bounds the response, and a search that large most likely runs and returns a long mixed list. In the browser checks, run FDA Brand name “pain relief” and record its row count and response size in the PR. If it is too slow on the Pi, raise it with the author as a separate change, not by adding the words back.

The queries used are at the end of this plan. Rerun them with the final word list, and put the final counts in the PR description.

## Decisions

The author decided all seven on 2026-12-10.

1. **Form-and-route-only names become unreachable by description** (decided 2026-12-10: accept). These are the 11 NADAC packages measured above, such as “EYE DROPS” and “ENEMA”. Help says such products can be found by NDC or by generic name in FDA search. A picked suggestion that matches exactly could reach them later. That belongs to the autocomplete item on short names, not to this PR.
2. **OTC label words stay searchable** (decided 2026-12-10). The backlog listed “relief” and “allergy” as generic. They describe what a product treats, not its form, route, or strength, and they narrow a search (see the table above). Leave “relief”, “allergy”, “pain”, “gas”, “child”, “children”, “childrens”, “adult”, “day”, and “night” out of the fixed list, and say why beside the list. Keep “gnp”: a store brand names no drug.
3. **A server test project** (decided 2026-12-10: keep it). The server has none. The backlog asks for a test on each side with the same examples. Add a small xUnit project at `server.Tests/`, a sibling of `server/`. It must not be a folder inside `server/`, because `server.csproj`'s default globs would compile its files into the API. In this PR, it tests only the rule. Both sides read one examples file, so the examples can't drift (see [Tests](#tests)).
4. **FDA: which name fields the rule checks.** Every non-empty name after trimming. A blocked brand name with a valid generic name gets a 400, because the brand field filters the match and would otherwise filter by “tablet”. NADAC drops a short description today, but no FDA field is dropped.
5. **The autocomplete strength units** (`STRENGTH_UNITS` in `library/drugNames.ts`). Leave them in `drugNames.ts`. They parse a strength's number and unit for matching, while this rule only asks whether a word is generic. Add a comment to each list pointing to the other. Every alphanumeric unit in `STRENGTH_UNITS` must also be a generic word, and a client test should check that against the examples file. `%` is the exception: the rule's word split treats it as a separator, so it is never a word, and the shared cases cover it through behavior instead (“1%” and “nasal spray 1%” are not searchable).
6. **Fold in the untrimmed FDA name fix** (backlog item “The FDA search validates untrimmed names”). The word check needs trimmed names, so this PR touches the same lines. Without it the rule has a gap: five spaces pass the untrimmed length check, have no words for the rule to block, and then the repository drops the empty filter and searches every active product. Trim in `PostAdvancedSearch`, validate and search with the trimmed values, and remove that backlog item.
7. **Partial generic words are generic, with an exceptions list built from the data** (decided 2026-12-10, from the PR review). NADAC description search is a contains match, so “table” and “ablet” each match about 18,830 descriptions on dev, as “tablet” does, and “capsu” matches 4,418. A word that is part of a generic word therefore counts as generic. That alone would wrongly block real whole words that happen to sit inside a generic word: the brand “integra” is inside “disintegrating”, the brand “transderm” inside “transdermal”, and “chloride” inside “hydrochloride”. So the server also sends `wholeWords`: every word that appears whole in a NADAC description or an FDA name and is part of a generic word without being generic itself. Those stay searchable. On dev that is about 100 words. Because whole NADAC abbreviations like “ointm”, “powd”, and “syr” would land in that list, the fixed list adds them as generic (see the draft below).

## The rule

A term is split into words as follows:

1. Lowercase it.
2. Split it on every character that is not an ASCII letter or digit. Spaces, commas, `%`, `/`, `-`, and `.` all separate words.
3. Drop empty words.

A word is generic when it is one of the following:

- all digits, such as “10” or “0” and “9” from “0.9”
- in `genericWords`
- digits followed by letters that are in `genericWords`, such as “10mg” or “24hr”. “4jointz” is not generic, and neither is “b12”, which starts with a letter.
- part of a word in `genericWords` and not in `wholeWords` (decision 7), such as “table”, “ablet”, or “capsu”. “integra” and “transderm” are in `wholeWords`, so they stay searchable.

A term is **searchable** when it has at least one word that is not generic. A term with no words, such as “_____” or “-----”, is not searchable: `IsSearchable` and `isSearchableTerm` return false for it. The length minimum can't catch it, since “_____” is five characters after trimming.

`genericWords` is the union of the following:

- **FDA words.** Each distinct `FdaProducts.DosageFormName`, plus each `RouteName` array element, from active products (`DelistedAt == null`), split by the same rule.
- **A fixed list** in `server/Constants/SearchRules.cs`, grouped with a one-line reason for each group. Where a single word needs explanation, give it its own reason. The draft, to check against the data:
  - NADAC abbreviations: `tab tabs cap caps susp sus suspen soln sol solu odt chew caplet packet pack vial inj inject injec eye ear drop syr oint ointm oin powd liq conc supp suppos supposit ophth vag inh inhal spr eff effer elix`. Many of these are parts of FDA words, and are listed so they don't land in `wholeWords` (decision 7). Review that list on the real data: any abbreviation found there belongs here.
  - Release words not already in the FDA set: `release er xr sr dr ec hr xl la cr ir`. “extended” and “delayed” already come from the FDA set.
  - Salt suffixes only: `hcl hydrochloride hbr hydrobromide succ succinate fumarate mesylate tartrate maleate besylate`. Not `sodium`, `potassium`, `calcium`, or `sod`, because they name drugs.
  - Units: `mg mcg ml g gm meq unit units iu`
  - Store brands: `gnp`. OTC label words such as “relief”, “allergy”, and “pain” are deliberately absent (decision 2). Note that beside the list, so no one adds them later.

Build the set once per cache lifetime in `FdaProductService` from the existing `ListUniqueDosageFormNamesAsync` and `ListUniqueRouteNamesAsync`, which app-init already calls. Cache it as the dosage-form and route lists are cached.

`wholeWords` is built after `genericWords`, from the same data the names lists read: every word of every `DrugPackages.NdcDescriptionLower`, and of every active FDA brand and generic name, split by the rule. It keeps the words that are part of a generic word but not in `genericWords` and not all digits. Build it in a service that can read both repositories, for example a small `SearchRulesService` that app-init and the two search endpoints use, and cache it with `genericWords` for `CacheDuration.Reference`. A weekly NADAC load can add a word, so the cache lifetime bounds how long a new brand inside a generic word stays blocked. Review the list once by hand when it's first built, and move any abbreviation in it to the fixed list.

The rule lives in one server method, `SearchRules.IsSearchable(string term, IReadOnlySet<string> genericWords, IReadOnlySet<string> wholeWords)`, and one client function, `isSearchableTerm(term, rules)` in a new `client/src/library/searchRules.ts`. The two implementations must split words identically. The shared examples file checks that.

## Server

1. **`SearchRules` in app-init.** Add `SearchRules` to `AppInitResponse`:

   ```json
   "searchRules": {
     "minNdcDescriptionLength": 5,
     "minNdcLength": 5,
     "maxNdcLength": 11,
     "minFdaNameLength": 5,
     "genericWords": ["aerosol", "..."],
     "wholeWords": ["chloride", "integra", "transderm", "..."]
   }
   ```

   The values remain 5, 5, 11, and 5. The autocomplete backlog item about the 5-character minimum decides whether to change them. Move `MIN_NDC_DESCRIPTION_LENGTH`, `MIN_NDC_LENGTH`, `MAX_NDC_LENGTH`, and `MIN_NAME_LENGTH` from `NadacService` and `FdaProductService` into `Constants/SearchRules.cs`, and have both services read them there. Keep `DosageFormNames` and `RouteNames` in the response. They are no longer needed for the client, so delete them only if nothing reads them, including `api/types.ts`. Cleaning that up is optional.
2. **NADAC `PostSearch`.** After trimming and lowercasing, if the description meets the minimum and `IsSearchable` is false, return a 400 with `{ message = "Include a drug name in your search." }`. Do this even when a valid NDC is also sent. A description shorter than the minimum is still dropped as before. Put the message in a constant beside the others, and never include the term.
3. **FDA `PostAdvancedSearch`.** Trim both names (decision 6). If any non-empty name fails `IsSearchable`, return the same 400. Then apply the existing rule that one name must meet the minimum.
4. **The names lists.** `NadacRepository.ListNamesAsync` and `FdaProductRepository.ListNamesAsync` already leave out names below the minimum. Also leave out names that are not searchable, so autocomplete never suggests a blocked term. Because the filter depends on FDA data, apply it in the service after the cached list is read. That way a reload of the FDA words doesn't need a new names cache key. If it must happen in the repository, the cache key must include the rule.
5. **The cache-warming list** (`CacheWarmingService`): every warmed term is a drug name (wegovy, ozempic, eliquis, and others), so it needs no change. Assert in a comment, or at startup in Development, that each term is searchable.

## Client

1. **Types and access.** Add `searchRules` to `AppInitResponse` and `AppInit` in `api/types.ts`, and map `genericWords` and `wholeWords` to `Set`s. Add `useSearchRules()` to `hooks/useAppInit.ts`. It returns the rules, or `null` while app-init is loading or after it failed.
2. **`library/searchRules.ts`** (new). This file defines `SearchRules`, `isSearchableTerm(term, rules)`, and a `blockedTermMessage(term)` helper for the field message. Delete `MIN_NDC_DESCRIPTION_LENGTH`, `MIN_NDC_LENGTH`, and `MAX_NDC_LENGTH` from `library/constants.ts`, and change every importer to take the rules.
3. **Validity checks take the rules.**
   - `isValidNadacSearch` and `isValidNadacNdc` (`nadacSearch.ts`), and `isValidFdaSearch` (`searchCriteria.ts`), take `rules: SearchRules | null`.
   - With `null`, apply no client checks. Any non-empty trimmed term, or any digits-only NDC, passes, and the server decides.
   - With rules, check the lengths from `rules`, and use `minFdaNameLength` for FDA. FDA no longer borrows the NADAC description minimum. Then check `isSearchableTerm` on the NADAC description and on each non-empty FDA name, following decision 4.
   - Update `nadacHandoffTerm`: the handoff skips a blocked name the same way it skips a short one.
   - **Keep `nadacTabTitle` free of the rules.** Today it returns `null` for a search that isn't valid. `NadacSearchPanel` uses its result for `appliedTitle`, the title the search on screen gave the tab, which `titleFollowsSearch` (`library/tabType.ts`) compares with the tab's title. A tab restored with “tablet” and titled “TABLET” would then get `null`, so Clear search and the next valid search would treat “TABLET” as a name the user chose and keep it. Have `nadacTabTitle` take the minimum description length but not the generic-word rule. It returns the trimmed description uppercased when it meets `minNdcDescriptionLength`, else “NDC …” when there is an NDC, else `null`. Keeping the length check preserves today's NDC fallback: with “tab” and NDC `3089321`, the server drops the short description and searches by NDC, so the title stays “NDC 3089321”, as the existing test in `nadacSearch.test.ts` expects. Leaving the word rule out keeps “TABLET” recognized on a restored tab. When app-init failed and there are no rules, use the description whenever it isn't empty, since the client then applies no checks of its own. `handleSearch` already checks validity before it renames. Add `tabType` or panel-level tests for Clear search and for a new valid search after a restored blocked search, with both an automatic title and a title the user chose, and keep the “tab” plus NDC case.
4. **Loads wait for the rules, as they already wait for the dates.** `useSearchLoad` passes `useLastAsOfDate().forSearch`, which is `null` while app-init is pending, so no load runs before app-init answers. Change `loadRequest(criteria, lastAsOfDate)` to `loadRequest(criteria, { lastAsOfDate, rules })`, with `rules` from the same app-init result: rules when it answered, or `null` when it failed. A restored tab saved as “tablet” before this change therefore does not search once rules arrive. Its field shows the message, and Search stays disabled.
5. **Saved state** (`persist.ts`). `readNadacCriteria` and `readFdaCriteria` run before app-init, and use `hasSearch` only to decide whether to keep exclusion lists. Make `hasSearch` rule-free: a trimmed term or NDC is present. Document why. A blocked or short term may keep its exclusions, but they filter nothing until a valid search runs. The saved shape doesn't change, so `VERSION` stays as is. Follow the `persisted-state` skill, and update `persist.test.ts`.
6. **The field message.** When a description or name meets the length minimum but is not searchable, pass `error: blockedTermMessage(term)` for that term in `NadacSearchPanel` and `FdaSearchPanel`. `SearchPanel` and `SuggestField` render `error` as MUI helper text, linked by `aria-describedby`. Show nothing below the minimum, as today, with one exception: in FDA search, a short blocked name that stops an otherwise valid search shows the message too. With “hcl” in **Brand name** and “metformin” in **Generic name**, the generic name meets the minimum but decision 4 rejects the brand, so without the message Search would be disabled with no reason given. Show it on the field that blocks.

   **The phone picker needs its own check.** Below `sm`, `SuggestField` passes `error` to `TermOpener`, the field the picker opens from. The open `TermPicker` edits a separate `draft`, and its `TextField` takes no error or helper text. Give `TermPicker` `error` and `helperText` props, passed to its `TextField` so MUI links the message to the input with `aria-describedby`. `SuggestField` works out the picker's message from `draft` with the same check, through a `validate(text)` callback that the panel passes in place of a fixed `error` string. Then the picker shows the message while the user types, before Done, and clears it once the text is fixed. Cancel discards the draft and leaves the field and its message as they were. Use the `accessibility` skill. Use this wording, written with `quoted`:

   > “tablet” doesn't name a drug. Add one, as in “metformin tablet”.

   The backlog's example, “‘tablet’ describes a dosage form,” requires a category for each word, which `genericWords` doesn't carry. This plan keeps one category-free message. The term can appear here because the message stays in the browser.
7. **A blocked term that reaches the server anyway** happens only after app-init failed. The 400 goes through the existing `QueryErrorToast` path. Confirm in the browser that the server's message is the toast text.

## Help and guides

- **Help** (`content/help/searching.md`): after the five-character line, add that a search needs a drug name. “tablet” or “oral solution” alone isn't searched, but “metformin tablet” is. Add that products named only by their form, such as “Eye Drops”, can be found by NDC, or by generic name in FDA search. Check “Things to try” and every Help search example against the rule. Follow the writing style guide, and bold control names.
- **`reporting/TEST_DRUGS.md`**: check each term against the rule.
- **AGENTS.md**: remove the “Minimum search lengths are duplicated” convention. In the Server section, say that app-init serves `searchRules`, which the client uses for minimums and the generic-word rule, and that the rule lives in `Constants/SearchRules.cs`. The labeler code limit stays duplicated. Keep that sentence.
- **`add-server-search` skill**, step 3: replace “Mirror each minimum in the client's `library/constants.ts`” with: read minimums from `SearchRules`, serve any new one in `searchRules`, and apply `IsSearchable` to any new name or description field. Also delete step 3's note that the FDA name check has an untrimmed-name gap in the backlog (decision 6 closes it). Update the Checks list too.
- **`add-search-field` skill**: if it describes validity checks, say they take the rules.
- **future-work.md**:
  - Remove this item.
  - Remove the untrimmed FDA names item (decision 6).
  - Update the autocomplete item “The 5-character search minimum blocks short names”: the minimums now live in `SearchRules` and app-init, and the client copies are gone.

## Tests

- **Shared examples**, `shared/search-rule-examples.json` at the repo root:
  - `genericWords`: a fixture list, a small FDA sample (including “tablet”, “capsule”, “transdermal”, “disintegrating”, and “hydrochloride”) plus the fixed list
  - `wholeWords`: a fixture list including “chloride”, “integra”, and “transderm”
  - `cases`: `{ term, searchable }` pairs
  - Required cases:
    - Blocked: “tablet”, “oral tablet”, “10 mg tablet”, “TABLET, FILM COATED”, “10mg tablet”, “eye drops”, “nasal spray 1%”, “1%”, “hcl”, “gnp tablet”, “table”, “ablet”, “capsu”, “table 10 mg”
    - Allowed: “integra”, “transderm”, “chloride”, “allergy relief”, “pain relief”, “metformin tablet”, “sodium chloride”, “potassium chloride”, “calcium carbonate”, “b12”, “0.9%saline”, “eliquis”
  - Edge cases: punctuation-only terms at or past the length minimum (“_____”, “-----”) and number-only terms (“12345”), which are not searchable
- **Server** (`server.Tests/`, xUnit). The project's purpose is to prove that the server's copy of the rule gives the same answers as the client's, without a running API or database. It references `server/` and holds two test classes:
  - `IsSearchable` over the shared cases.
  - The word-list builder: “TABLET, FILM COATED” and a route array split into words, the fixed list merged in, and “sodium”, “potassium”, and “calcium” never generic.

  Endpoints, 400s, and the names lists stay with the Swagger checks below. Add `dotnet test` to the README beside `dotnet build`. Check that `deploy.yml` builds the server by its project path, so a new sibling project doesn't change the deploy. Later server work can add tests for other pure rules here, such as `LikePattern`, `NormalizeNdc`, `ValidateLabelerCodes`, and `LabelerGroups.Normalize`. Those belong to the backlog's “Tests are thin” item, not to this PR.
- **Client** (Vitest): `searchRules.test.ts` runs `isSearchableTerm` over the shared cases. Add one test that every `STRENGTH_UNITS` word is generic in the fixture (decision 5). Extend `nadacSearch.test.ts` and `searchCriteria.test.ts` for both `rules: null` (no checks) and blocked terms, `persist.test.ts` for `hasSearch`, and add a `fdaNadacHandoff` test that a blocked brand with a valid generic name hands off the generic name.

## Checks

Run `dotnet build` and `dotnet test`. In `client/`, run `npm run lint`, `npm test`, and `npm run build`. Then, with servers from a claimed worktree slot (`worktree-servers` skill):

- [ ] Swagger: NADAC `{ ndcDescription: "tablet" }` returns 400 with the generic message. The same with a valid NDC also returns 400. “tab” plus a valid NDC searches by NDC. “_____” returns 400, not a search of every description. “metformin tablet” and “sodium chloride” return results. “ablet” returns 400, and “integra” returns results.
- [ ] Swagger: FDA, brand “tablet”, generic “metformin” returns 400. Generic “metformin” alone returns results. A name of five spaces returns 400, not a search of everything.
- [ ] The server console shows no term from any of these requests.
- [ ] `GET /api/app-init` includes `searchRules`. `nadac-prices/names` and `fda-products/names` contain no blocked names, such as “EYE DROPS”, and still contain “ALLERGY RELIEF”.
- [ ] NADAC Description: typing “tablet” shows the message and disables Search. Adding “ metformin” clears the message. FDA Brand and Generic name work the same way.
- [ ] FDA: “hcl” in Brand name with “metformin” in Generic name shows the message on Brand name, and Search stays disabled. Removing “hcl” enables Search.
- [ ] Phone width: in the Description picker, typing “tablet” shows the message before Done, adding “ metformin” clears it, and Cancel leaves the field's text and message unchanged. Done with “tablet” puts the message on the field.
- [ ] Autocomplete never offers a blocked name.
- [ ] A workspace tab saved with “tablet”, which can be made by editing `localStorage` before loading the branch, restores without searching, shows the message, and keeps Search disabled.
- [ ] With app-init blocked in the browser, a typed “tablet” search runs, and the toast shows the server's message.
- [ ] The FDA → NADAC handoff: with a short brand name that isn't generic and a valid generic name that together find no priced FDA results, **Search NADAC** carries the generic name. A blocked brand can't reach the handoff, because decision 4 stops that search and the notice needs a successful result, so `nadacHandoffTerm` skipping a blocked name is a unit test instead (below).

## Queries

These queries run against the dev database. `gw` is the generic set: the FDA words plus the fixed list.

```sql
create temp table gw as
select distinct lower(x.w) word
from "FdaProducts",
  regexp_split_to_table(coalesce("DosageFormName", '') || ' ' || coalesce(array_to_string("RouteName", ' '), ''), '[^A-Za-z0-9]+') as x(w)
where x.w <> '' and "DelistedAt" is null
union select unnest(string_to_array('tab tabs cap ... gnp', ' '));  -- the fixed list

-- Common NADAC words outside the generic set, by NDC count, to review for the fixed list
with nw as (
  select distinct "Ndc", x.w word
  from "DrugPackages", regexp_split_to_table("NdcDescriptionLower", '[^a-z0-9]+') as x(w)
  where length(x.w) >= 3
)
select word, count(*) from nw
where word not in (select word from gw) and word !~ '^[0-9]'
group by word order by count(*) desc limit 100;

-- wholeWords: NADAC description words that are part of a generic word but not generic.
-- Add the FDA brand and generic name words the same way. Review for abbreviations.
with nw as (
  select distinct "Ndc", x.w word
  from "DrugPackages", regexp_split_to_table("NdcDescriptionLower", '[^a-z0-9]+') as x(w)
  where x.w <> '' and x.w !~ '^[0-9]+$'
)
select nw.word, count(distinct nw."Ndc"), min(g.word) as inside
from nw join gw g on g.word like '%' || nw.word || '%' and g.word <> nw.word
where nw.word not in (select word from gw)
group by nw.word order by 2 desc;

-- Packages whose description has no searchable word
select "NdcDescriptionLower" from "DrugPackages" d
where not exists (
  select 1 from regexp_split_to_table(d."NdcDescriptionLower", '[^a-z0-9]+') as x(w)
  where x.w <> '' and x.w !~ '^[0-9]+$' and x.w not in (select word from gw)
    and not (x.w ~ '^[0-9]+[a-z]+$' and regexp_replace(x.w, '^[0-9]+', '') in (select word from gw))
);
```

Rerun the second query with the FDA names (`ProprietaryName` and each `NonProprietaryName` element of active products) in place of `NdcDescriptionLower`. The 2026-12-10 counts above used a rougher number pattern, so the final counts may differ slightly.
