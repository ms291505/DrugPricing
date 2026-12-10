# AGENTS

Orientation for coding and review agents, and the entry point for project guidance (`CLAUDE.md`
only points here). Each rule has one home, and the other guides link to it rather than repeat it.

## What this project is

A portfolio full-stack app for storing, serving, and graphing US drug prices:

- **Postgres:** NADAC prices and FDA NDC product and package reference data.
- **`etl/`:** Python that loads NADAC (weekly CSVs from `download.medicaid.gov`, the price
  series) and the FDA NDC directory (`accessdata.fda.gov/cder/ndctext.zip`, used to find and
  filter drugs).
- **`server/`:** a .NET 10 minimal API, mostly reads.
- **`client/`:** React 19, TypeScript, Vite, and MUI; search and chart prices over time.
- **`reporting/sql/`** holds ad-hoc analysis SQL, and `.github/workflows/deploy.yml` deploys to a
  Raspberry Pi.

It is a learning project: be opinionated in review, and lead on tasks the author flags as
outside their skill set.

## Where guidance lives

- **[client/AGENTS.md](client/AGENTS.md): read it before editing or reviewing `client/`.** Claude
  Code loads it through `client/CLAUDE.md` once a client file is read. Chart and card rules are in
  [client/CHARTS.md](client/CHARTS.md), and result tables and price activity in
  [client/RESULTS.md](client/RESULTS.md).
- **Skills** hold the procedure for one kind of change; see [Skills](#skills).
- The [documentation index](docs/README.md) includes the
  [writing style guide](docs/README.md#writing-style). Keep implementation plans in `docs/plans/`,
  review observations in `docs/reviews/`, and draft user-facing copy in `docs/content/`. The
  backlog is [docs/future-work.md](docs/future-work.md). Code-specific guidance stays beside its
  code.

## Privacy

A drug search can reveal a health condition, so search terms stay with the user.

- **Never record a search term on the server:** not in stdout, logs, traces, or error reports.
- **Searches are POSTs** so their terms stay out of URLs, which proxies, access logs, and tracing
  record by default. Keep new searches that way.
- **Labeler and drug names are matched in the browser** (`client/src/library/labelers.ts` and
  `drugNames.ts`) against the full lists `fda-products/labelers`, `nadac-prices/names`, and
  `fda-products/names` send, so nothing typed in Labeler leaves the browser, and a drug name
  leaves it only in the Search POST.
- **The workspace is the only search state kept between visits.** Standalone Search state
  (criteria and shared pins) is in `sessionStorage`, kept until the browser tab closes. Settings
  and the last Search source stay in `localStorage` because they reveal nothing about a search.

## Data rules for every layer

- **Dates:** API dates are calendar days that `new Date("YYYY-MM-DD")` reads as UTC midnight.
  Every display goes through the UTC helpers in `client/src/library/dates.ts`; local formatting
  shows the day before in the Americas.
- **Never assume one price per NDC per date.** At FDA product level, several packages share a
  series; charts and tables average them per date (`seriesByDate` in
  `client/src/library/prices.ts`).
- **NADAC NDCs are stored without leading zeros** (`3089321` for `00003-0893-21`), the same as
  FDA's `NdcPackageCodeStripped`, the join key. Don't rebuild a dashed code from a NADAC NDC
  (4-4-2, 5-3-2, and 5-4-1 are ambiguous); take it from the FDA join. The client converts NDC
  input with `toStoredNadacNdc` (`library/ndc.ts`) and displays the stored form on purpose.
- **`ProductNdc` is the FDA product key**, not `ProductId`, which the FDA reissues
  (`{ProductNdc}_{guid}`) on every change. Never join or upsert on `ProductId`.
- **`DelistedAt` is a soft delete:** the FDA load stamps the rows it touches and delists the rest
  (`etl/fda/tombstone_fda.py`), and a row that comes back is un-delisted. Every FDA query filters
  `DelistedAt == null`.

## Server (`server/`)

Layering: `Endpoints/` → `Services/` → `Data/Repositories/` → `Data/DrugPricingContext.cs`. New
logic goes in `Services/` and data access in `Data/Repositories/`, not in endpoints. Caching lives
in the repositories (keys and durations in `Constants/`), and at startup
`Services/CacheWarmingService.cs` warms the NADAC dates, the labeler groups, and a fixed list of
NADAC searches. **Before adding or changing a search endpoint or the
query it runs, use the [`add-server-search`](.agents/skills/add-server-search/SKILL.md) skill.**

Endpoints whose use isn't obvious from `Endpoints/`: the client reads only the NADAC date range
and `searchRules` from `app-init`, not its name lists; `nadac-prices/advanced-search` is a stub; POST
`fda-products/advanced-search` is the FDA page's only search; `fda-products/labelers` sends
every labeler group; and `nadac-prices/names` and `fda-products/names` send every searchable
description (with its price dates and the as-of calendar) and every priced brand and generic name,
for the autocomplete fields to match in the browser.

- **`app-init` serves `searchRules`,** which the client uses for the length minimums and the
  generic-word rule (a text search must name a drug, so "tablet" alone is refused with a 400 and
  "metformin tablet" runs). The rule lives in `Constants/SearchRules.cs`, with its shared cases in
  `shared/search-rule-examples.json`, which the server tests (`server.Tests/`) and the client tests
  both run. Apply `SearchRules.IsSearchable` to any new name or description field.
- **Every search counts its rows first and refuses past `SearchLimits.MaxRows`** with a 422
  `too-many-rows` (`Endpoints/SearchErrors.cs`) before loading anything, and returns
  `LimitedRows<T>`, never a `null`. An FDA search counts packages as rows too.
- **Every `EF.Functions.ILike` on a search term goes through `LikePattern`**
  (`Data/LikePattern.cs`). Never interpolate a term into a pattern: `_____` passes the minimum
  length and matches every row.
- The NADAC `ndc` is normalized (trimmed, leading zeros stripped, as `toStoredNadacNdc` does for
  undashed input) and must be 5 to 11 digits (`NadacService.ValidateNdc`), else 400.
- NADAC description search is an `ILIKE '%term%'` match on `DrugPackages.NdcDescriptionLower`.
  Trigram similarity is used only behind the stubbed advanced search, but a fresh database still
  needs `CREATE EXTENSION IF NOT EXISTS pg_trgm;` for the `*_trgm_ops` indexes.
- **Labelers are groups.** FDA spells one company many ways (Dr. Reddy's: 43 spellings on 4
  labeler codes), so `Data/LabelerGroups.cs` joins spellings whose names normalize alike or that
  share a code, and the groups are cached for `CacheDuration.Reference`. A search sends the
  picks' codes (`LabelerCodes`, 4 to 6 digits), matched as `ProductNdc LIKE ANY ('code-%', ...)`
  in the product query, so the row count includes them. The count of codes is limited as sent,
  not as distinct codes, so a body can't repeat one code into a huge `LIKE ANY`.
- **Picks only narrow a name search; a labeler alone is never a search** (decided 2026-11-27):
  codes without a name get a 400, and a saved tab with only picks restores them without
  searching. A labeler is the NDC's registrant, not always the parent company; Help's "Finding a
  company's products" explains it, and no alias table is kept.
- `NdcExcludeFlag`, `Services/FdaPackageSearchResult.cs`, and `Data/DefaultSearches.json` are
  unused, not gaps to close.
- Dev needs `server/appsettings.Development.json` (gitignored; copy the `example.` file) with
  `DevClientHost` set. Production reads the `PG*` environment variables, and its CORS origins are
  hardcoded.
- C# uses 2-space indents (`server/.editorconfig`), nullable, and implicit usings.

```bash
docker compose up -d          # local Postgres (drug_dev on :5432)
dotnet run                    # http://localhost:5250, Swagger at /swagger
dotnet ef migrations add <Name>
```

## ETL (`etl/`), Python 3.13

`python drug_pricing_etl.py <dev|test|prod>` loads `.env.<mode>` (`config.py`) and asks whether
to update FDA, NADAC, or both. `nadac/update_nadac.py` and `fda/update_fda.py` orchestrate fetch,
parse, and load; then NADAC runs `update_drug_package` (it fills `DrugPackages`, which description
search reads) and FDA runs `tombstone_fda.py`. Tests: `pytest` (models and parsing only).

- **Connection ownership.** The two orchestrators own the connection, the run timestamp, and the
  single `commit()`. Loaders and queries take `conn` first, never connect or commit, and raise
  (never `sys.exit()`) so the transaction rolls back. The whole FDA load is one transaction.
- `library/db.py`'s `test_connection` borrows its connection: don't use it with
  `with connection as conn:`, which closes the connection in psycopg3.
- **Parsing** (`library/parsing.py`): only `None` or NaN counts as missing, and anything else
  unexpected raises. Never call `pd.to_datetime` on a scalar or use `iterrows()` per row.
- **FDA duplicates:** one file can have several rows per `ProductNdc`, and
  `load_fda_products.py` keeps one per group (`DISTINCT ON`, latest `StartMarketingDate`), which
  inherits all the group's packages. Packages are filtered on loaded `product_ndc`, never
  `product_id`. Groups that disagree on dosage form, product type, or ingredients are logged as a
  warning and merged anyway: FDA data rot, not a code fault.
- Models in `library/models.py` mirror `server/Models/`; keep them in sync.
- Each NADAC file is cumulative year to date (about 1.2M rows by late year): keep
  `NADAC_FILTER_BEFORE_INSERT` on. Which file an unattended `--nadac` run picks, and when to
  schedule it, are in the README's [Deployment](README.md#deployment).

## Conventions across layers

- Keep the NADAC types aligned: `server/Models/NadacPrice.cs`, `etl/library/models.py`, and
  `client/src/library/types.ts` with `src/api/types.ts`.
- **The labeler code limit is duplicated:** `SearchLimits.MaxLabelerCodes` and
  `MAX_LABELER_CODES`. Change both. An FDA search needs a name of the minimum length, which both
  sides read from `SearchRules` (`FdaProductEndpoints`, `isValidFdaSearch`); Labeler picks don't
  count toward it.
- **`LabelerGroups.Normalize` and the client's `normalizeLabeler` mirror each other;** change both.
- A repository method that calls `TryGetValue` must also write through `_cache.SetList`
  (`Data/CacheExtensions.cs`), with its own `CacheKeys` key (a shared key serves one list as
  another). The cache has a `SizeLimit` in rows, so a `Set` without a `Size` throws.
- Markdown line length (`MD013`) is not linted.
- Never read, echo, or commit `etl/.env*` (except `.env.example`) or
  `server/appsettings.Development.json`; they hold real credentials.
- Don't search or edit `client/dist/`, `server/bin/`, `server/obj/`, or `etl/.venv/`.

## Branching and deployment

Feature branches open PRs against `dev`, and `dev` is merged into `main` to ship. Never target
`main` from a feature branch.

A push to `main` runs `deploy.yml` on a self-hosted Raspberry Pi runner: it rsyncs `etl/` and the
built client (both `--delete`), publishes the server, and restarts the service. Setup and the ETL
schedule are in the README's [Deployment](README.md#deployment).

**No agent ever accesses the Pi:** no SSH, no commands, and no reading its files, logs, or cron
output. Deploys happen only when the author merges to `main`, and anything on the Pi is checked by
asking the author. When a problem could come from production, say so, and ask the author to check
the specific setting or service. See the [production setup](docs/production.md) for the request path and daily schedule. These live on the Pi outside the repo:

- The client's `.env.production` (`VITE_API_URL`), copied in at build time from
  `/home/ghrunner/config/drugpricing-client/`. Check it when a deploy calls the wrong API.
- The server's `appsettings.json`, which the deploy keeps, and the `PG*` environment variables it
  reads for the database.
- The `drugpricing` service, which the deploy restarts.
- The ETL's `.env` file and virtual environment beside the synced `etl/`, and the cron job that
  runs it and its log.

### Worktrees

**Before starting any server from a worktree, use the `worktree-servers` skill.** These rules
protect other sessions' servers, even when the skill isn't loaded:

- Claim a slot (`.agents/skills/worktree-servers/claim-slot.sh`) before starting a server, and use
  only that slot's `launch.json` configs. The author's own servers are on 5173 and 5250.
- Never remove another slot's link, even a dangling one; only the author removes stale links.
- A branch that adds a migration needs its own database; ask the author for one.
- Stop only what this session started (`preview_stop` with the ids `preview_start` returned).
  Never kill by port.
- Shut your servers down as soon as the browser checks are done, then release the slot.

## Skills

Each skill is a folder in `.agents/skills/` with a `SKILL.md` (the Agent Skills format), and
`.claude/skills` is a symlink to it. An agent that doesn't load skills reads the file named here
before doing or reviewing that kind of work.

| Skill | File | Use before doing or reviewing |
| --- | --- | --- |
| `worktree-servers` | [.agents/skills/worktree-servers/SKILL.md](.agents/skills/worktree-servers/SKILL.md) | Starting, checking, or stopping dev servers from a worktree; changes to the slot scripts or worktree configs |
| `add-server-search` | [.agents/skills/add-server-search/SKILL.md](.agents/skills/add-server-search/SKILL.md) | Adding or changing a server search endpoint, its request, or the repository query or caching behind it |
| `add-search-field` | [.agents/skills/add-search-field/SKILL.md](.agents/skills/add-search-field/SKILL.md) | Adding or changing a NADAC or FDA search field or filter, or how Search, Clear search, load, and refine behave |
| `persisted-state` | [.agents/skills/persisted-state/SKILL.md](.agents/skills/persisted-state/SKILL.md) | Adding or changing anything saved to `localStorage` or `sessionStorage`, or `library/persist.ts` |
| `accessibility` | [.agents/skills/accessibility/SKILL.md](.agents/skills/accessibility/SKILL.md) | Adding or changing a control, dialog, menu, status message, focus behavior, touch target, or narrow layout |
| `theme` | [.agents/skills/theme/SKILL.md](.agents/skills/theme/SKILL.md) | Adding a color, palette role, or chart series color, or retheming |

## Reviews

Known problems and planned work are in [docs/future-work.md](docs/future-work.md). Don't report
one of its items as a new finding, but do report a change that makes one worse or brings back a
problem it fixed. Add new problems to it rather than fixing them inside unrelated work.
