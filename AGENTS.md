# AGENTS

Orientation for coding and review agents, and the entry point for project guidance (`CLAUDE.md`
only points here). Client rules are in [client/AGENTS.md](client/AGENTS.md): read it before
editing or reviewing `client/`. Procedures for one kind of change are skills, listed under
[Skills](#skills).

The [documentation index](docs/README.md) includes the [writing style guide](docs/README.md#writing-style). Keep implementation
plans in `docs/plans/`, review observations in `docs/reviews/`, and draft user-facing copy in
`docs/content/`. The backlog is `docs/future-work.md`; code-specific guidance stays beside its code.

## What this project is

A portfolio full-stack app for storing, serving, and graphing US drug prices:

- **Postgres** — NADAC prices and FDA NDC product/package reference data.
- **`etl/`** — Python that downloads, parses, and loads NADAC (weekly CSVs from
  `download.medicaid.gov`, the price series) and the FDA NDC directory
  (`accessdata.fda.gov/cder/ndctext.zip`, used to resolve and filter drugs).
- **`server/`** — .NET 10 minimal API, mostly reads.
- **`client/`** — React 19 + TypeScript + Vite + MUI; search and chart prices over time.
- `reporting/sql/` — ad-hoc analysis SQL. `.github/workflows/deploy.yml` — deploy to a Pi.

It is a learning project: be opinionated in review, and lead on tasks the author flags as
outside their skill set.

## Server (`server/`)

`Program.cs` wires CORS, `IMemoryCache`, the `DbContext`, DI, Swagger (dev), endpoints, then
runs `Database.Migrate()`. Layering: `Endpoints/` → `Services/` → `Data/Repositories/` →
`Data/DrugPricingContext.cs`. Caching lives in the repositories (keys and TTLs in `Constants/`);
`Services/CacheWarmingService.cs` warms it from `Data/DefaultSearches.json`. EF mapping is in
`Data/Configurations/`, entities in `Models/`.

API (`/api`): `up`, `app-init` (NADAC date range; the client uses only that, not the name
lists), `nadac-prices/{id}`, POST `nadac-prices/search` (JSON `NadacSearchRequest`:
`ndcDescription`, `ndc`, `minDate`, `maxDate`), `nadac-prices/advanced-search` (stub), POST
`fda-products/advanced-search` (JSON `AdvancedFdaSearchRequest`; the FDA page's only search),
`fda-products/labelers` (every labeler group, for the client's Labeler field).

Gotchas:

- **Never record a search term on the server:** not in stdout, logs, traces, or error reports.
  A drug search can reveal a health condition. Searches are POSTs so their terms stay out of
  URLs, which proxies, access logs, and tracing record by default; keep new searches that way.
- **Every search counts its rows first and refuses past `SearchLimits.MaxRows`** with a 422
  `too-many-rows` (`Endpoints/SearchErrors.cs`), before loading anything. The repository runs a
  bounded count (`Take(limit + 1).CountAsync()`) and the load in one `REPEATABLE READ`
  transaction over one shared query builder, and returns `LimitedRows<T>`, never a `null`. An
  FDA search counts packages as rows too. The client shows the refusal as `TooManyRowsNotice`
  above the results, not a toast. Search endpoints take a `CancellationToken` and pass it down.
- The NADAC `ndc` is normalized (trimmed, leading zeros stripped, as `toStoredNadacNdc` does
  for undashed input) and must be 5 to 11 digits (`NadacService.ValidateNdc`), else 400.
- NADAC description search is an `ILIKE '%term%'` match on `DrugPackages.NdcDescriptionLower`.
  Trigram similarity is used only behind the stubbed advanced search, but a fresh DB still needs
  `CREATE EXTENSION IF NOT EXISTS pg_trgm;` for the `*_trgm_ops` indexes.
- **Every `EF.Functions.ILike` on a search term goes through `LikePattern`** (`Data/LikePattern.cs`):
  `EF.Functions.ILike(column, LikePattern.Contains(term), LikePattern.EscapeCharacter)`. Never
  interpolate a term into a pattern: `_____` passes the minimum length and matches every row.
- **`ProductNdc` is the FDA product key**, not `ProductId`, which the FDA reissues
  (`{ProductNdc}_{guid}`) on every change. Never join or upsert on `ProductId`.
- **NADAC NDCs are stored without leading zeros** (`3089321` for `00003-0893-21`), the same as
  FDA's `NdcPackageCodeStripped`, the join key. Don't rebuild a dashed code from a NADAC NDC
  (4-4-2, 5-3-2, 5-4-1 are ambiguous); take it from the FDA join. The client converts NDC input
  with `toStoredNadacNdc` (`library/ndc.ts`) and displays the stored form on purpose.
- **`DelistedAt` is a soft delete**: the FDA load stamps the rows it touches and delists the
  rest (`etl/fda/tombstone_fda.py`); a row that comes back is un-delisted. Every FDA query must
  filter `DelistedAt == null`.
- **Labelers are groups, matched in the client.** FDA spells one company many ways (Dr. Reddy's:
  43 spellings on 4 labeler codes). `ListLabelerGroupsAsync` reads one row per spelling and
  code, and `Data/LabelerGroups.cs` joins rows whose names normalize alike or that share a code
  (5,128 groups, 2026-11); the groups are cached for `CacheDuration.Reference`, and
  `fda-products/labelers` sends them all. The client matches typed text against them in memory
  (`library/labelers.ts`), so nothing typed leaves the browser. A search's `LabelerCodes` count
  is limited as sent, not as distinct codes, so a body can't repeat one code into a huge
  `LIKE ANY`. **Picks only narrow a name search; a labeler alone is
  never a search** (decided 2026-11-27): codes without a name get a 400, and a saved tab with
  only picks restores them without searching. **Picks apply at once, like Dates** (also
  2026-11-27): `fdaLoadHolds` keeps a load whose codes hold the picks (none loaded holds every
  labeler) and `refineFda` filters it with `matchesLabelerCodes`, the server's
  `LIKE 'code-%'` rule; anything else fetches, as does any change after a 422. They're not a
  new search: exclusions stay and no result toast shows. **`LabelerGroups.Normalize` and the client's
  `normalizeLabeler` mirror each other; change both.** A labeler search sends the picks' codes
  (`LabelerCodes`, 4 to 6 digits), which the repository matches as `ProductNdc LIKE ANY
  ('code-%', ...)` in the product query, so the result cap's count includes it. A labeler is
  the NDC's registrant, not always the parent company: Help's "Finding a company's products"
  explains it, and no alias table is kept.
- `NdcExcludeFlag` and `Services/FdaPackageSearchResult.cs` are unused, not gaps to close.
- Dev needs `server/appsettings.Development.json` (gitignored; copy the `example.` file) with
  `DevClientHost` set. Production reads the `PG*` env vars, and its CORS origins are hardcoded.
- C# uses 2-space indents (`server/.editorconfig`), nullable and implicit usings.

```bash
docker compose up -d          # local Postgres (drug_dev on :5432)
dotnet run                    # http://localhost:5250, Swagger at /swagger
dotnet ef migrations add <Name>
```

## Client (`client/`)

React 19 + TypeScript + Vite + MUI. **Read [client/AGENTS.md](client/AGENTS.md) before editing or
reviewing `client/`**: it holds the client rules, and Claude Code loads it with
`client/CLAUDE.md` once a client file is read. Chart and card rules are in
[client/CHARTS.md](client/CHARTS.md), and result tables in [client/RESULTS.md](client/RESULTS.md).

Rules for every layer that the client shows most:

- **Dates:** API dates are calendar days that `new Date("YYYY-MM-DD")` reads as UTC midnight.
  Every display goes through the UTC helpers in `client/src/library/dates.ts`; local formatting
  shows the day before in the Americas.
- **Never assume one price per NDC per date.** At FDA product level, several packages share a
  series; charts and tables average them per date (`seriesByDate` in `library/prices.ts`).
- **The workspace is the only search state kept between visits.** Standalone Search state
  (criteria and shared pins) is in `sessionStorage`, kept until the browser tab closes; Settings
  and the last Search source stay in `localStorage` because they reveal nothing about a search.

## ETL (`etl/`) — Python 3.13

`python drug_pricing_etl.py <dev|test|prod>` loads `.env.<mode>` (`config.py`) and asks whether
to update FDA and/or NADAC. `nadac/update_nadac.py` and `fda/update_fda.py` orchestrate
fetch → parse → load, then NADAC runs `update_drug_package` (it fills `DrugPackages`, which
description search reads) and FDA runs `tombstone_fda.py`. `library/timing.py`'s `timed(label)`
prints the `[timing] <stage>: <s>s (ok|failed)` lines in the cron log. Models are in `library/models.py` and mirror
`server/Models/`; keep them in sync. Tests: `pytest` (models and parsing only).

- **Connection ownership.** The two orchestrators own the connection, the run timestamp and the
  single `commit()`. Loaders and queries take `conn` first, never connect or commit, and raise
  (never `sys.exit()`) so the transaction rolls back. The whole FDA load is one transaction.
- `library/db.py`'s `test_connection` borrows its connection: don't use it with
  `with connection as conn:`, which closes the connection in psycopg3.
- **Parsing** (`library/parsing.py`): only `None`/NaN counts as missing; anything else unexpected
  raises. Never call `pd.to_datetime` on a scalar or use `iterrows()` per row (they were most of
  the old parse time).
- **FDA duplicates**: one file can have several rows per `ProductNdc`; `load_fda_products.py`
  keeps one per group (`DISTINCT ON`, latest `StartMarketingDate`), which inherits all the
  group's packages. Packages are filtered on loaded `product_ndc`, never `product_id`. Groups
  that disagree on dosage form, product type or ingredients are logged as a warning and merged
  anyway (~11 as of the 2026-09 file): FDA data rot, not a code fault.
- Each NADAC file is cumulative year to date (~1.2M rows by late year): keep
  `NADAC_FILTER_BEFORE_INSERT` on. An unattended `--nadac` run before noon Eastern on
  Wednesday selects the previous week’s file (`most_recent_wednesday`). From noon it asks for
  that Wednesday’s file, and if CMS hasn’t published it yet, `fetch_nadac` exits with
  `NADAC_NOT_200` and nothing retries: schedule at or after noon and retry until it loads. See
  [Deployment](README.md#deployment).

## Deployment and branching

A push to `main` runs `deploy.yml` on a self-hosted Raspberry Pi runner: it rsyncs `etl/` and
the built client (both `--delete`), publishes the server (keeping its `appsettings.json`), and
restarts the `drugpricing` service. The client builds with the `.env.production` copied from
`/home/ghrunner/config/drugpricing-client/`; check it when a deploy calls the wrong API.
Feature branches open PRs against `dev`; `dev` is merged
into `main` to ship. Never target `main` from a feature branch.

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

Each skill is a folder in `.agents/skills/` with a `SKILL.md` (the Agent Skills format);
`.claude/skills` is a symlink to it. An agent that doesn't load skills reads the file named here
before doing or reviewing that kind of work.

| Skill | File | Use before doing or reviewing |
| --- | --- | --- |
| `worktree-servers` | [.agents/skills/worktree-servers/SKILL.md](.agents/skills/worktree-servers/SKILL.md) | Starting, checking, or stopping dev servers from a worktree; changes to the slot scripts or worktree configs |
| `add-search-field` | [.agents/skills/add-search-field/SKILL.md](.agents/skills/add-search-field/SKILL.md) | Adding or changing a NADAC or FDA search field or filter, or how Search, Clear search, load, and refine behave |
| `persisted-state` | [.agents/skills/persisted-state/SKILL.md](.agents/skills/persisted-state/SKILL.md) | Adding or changing anything saved to `localStorage` or `sessionStorage`, or `library/persist.ts` |
| `accessibility` | [.agents/skills/accessibility/SKILL.md](.agents/skills/accessibility/SKILL.md) | Adding or changing a control, dialog, menu, status message, focus behavior, touch target, or narrow layout |
| `theme` | [.agents/skills/theme/SKILL.md](.agents/skills/theme/SKILL.md) | Adding a color, palette role, or chart series color, or retheming |

## Conventions

- Keep the NADAC types aligned: `server/Models/NadacPrice.cs`, `etl/library/models.py`,
  `client/src/library/types.ts` + `src/api/types.ts`.
- Minimum search lengths are duplicated: server `NadacService`/`FdaProductService`, client
  `library/constants.ts`. Change both. So is the labeler code limit: `SearchLimits.MaxLabelerCodes`
  and `MAX_LABELER_CODES`. An FDA search needs a name of the minimum length on both sides
  (`FdaProductEndpoints`, `isValidFdaSearch`); Labeler picks don't count toward it.
- New server logic goes in `Services/`, data access in `Data/Repositories/`, not in endpoints.
- A repository method that calls `TryGetValue` must also `_cache.Set` through `SetList`
  (`Data/CacheExtensions.cs`), with its own `CacheKeys` key (a shared key serves one list as
  another). The cache has a `SizeLimit` in rows, so a `Set` without a `Size` throws.
- Markdown line length (`MD013`) is not linted.
- Never read, echo, or commit `etl/.env*` (except `.env.example`) or
  `server/appsettings.Development.json`; they hold real credentials.
- Don't search or edit `client/dist/`, `server/bin/`, `server/obj/`, `etl/.venv/`.

## Known rough edges (fair game for review)

Planned work is in [docs/future-work.md](docs/future-work.md). Don't flag its items as new findings; add
to it rather than fixing them inside unrelated work.

- `nadac-prices/advanced-search` is a stub; its request is bound `[FromBody]` on a GET.
- `NadacRepository.ListSearchResultsAsync` never calls `_cache.Set`, so NADAC searches aren't
  cached.
- No server tests; client tests cover `library/` only; ETL fetch, load and tombstone are untested.
- `NadacPrice.loaded_at` defaults to `datetime.now()` at import time (harmless; nothing keys off
  it). Don't copy it: the FDA models dropped that default because tombstoning needs an explicit
  per-run timestamp.
