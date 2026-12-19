---
name: add-server-search
description: Use when adding, changing, or reviewing a server search endpoint, a search request type, or a repository query that a search runs (for example, an endpoint to search by ingredient, a new search parameter, or caching a search), in server/Endpoints, server/Services, or server/Data/Repositories.
---

# Add a server search

The two searches to copy are POST `nadac-prices/search` (`Endpoints/NadacPriceEndpoints.cs`,
`NadacService`, `NadacRepository.ListSearchResultsAsync`) and POST
`fda-products/advanced-search` (`Endpoints/FdaProductEndpoints.cs`, `FdaProductService`,
`FdaProductRepository.ListAdvancedSearchResultsAsync`). The privacy and `LikePattern` rules are
also in the root [AGENTS.md](../../../AGENTS.md#privacy), because other edits can break them.

## Steps

1. **A POST with a JSON body.** The terms travel in the body, never in the route or query
   string, which proxies, access logs, and traces record. Keep the comment above `MapPost` that
   says why. A GET is only for a request with nothing the user typed in it, like
   `fda-products/labelers`.
2. **Never record a term.** Not in a log line, an exception message, a trace attribute, or an
   error response. A 400 says what's wrong with the request ("An NDC search needs 5 to 11
   digits") without echoing the term.
3. **Normalize each term, validate the normalized term, and search with that same term.** Trim
   (and lowercase or strip, as the column needs) before checking the length, then pass the
   normalized value to the service and the query, as `PostSearch` does with `cleanDescriptionInput`
   and `NormalizeNdc`. Validating the raw input lets five spaces pass the minimum, and the
   repository's `IsNullOrWhiteSpace` then drops the filter and searches everything. Checks live in
   the service (`ValidateNdcDescription`, `ValidateNdc`, `ValidateNameSearch`), and the endpoint
   turns a failure into `TypedResults.BadRequest(new { message })`, as an NDC that isn't 5 to 11
   digits is refused rather than dropped. **Read minimums from `SearchRules`**, serve any new one
   in app-init's `searchRules`, and apply `SearchRules.IsSearchable` to any new name or
   description field, so a term of only generic words gets a 400. The client reads the same
   `searchRules` in its checks (`isValidFdaSearch`, `nadacSearch.ts`), so it never sends a search
   the server refuses.
4. **Count before loading, in one snapshot.** One private method builds the search's query, and
   both the count and the load read it. Open a `REPEATABLE READ` transaction, run the bounded count
   `query.Take(limit + 1).CountAsync(cancellationToken)`, return `LimitedRows<T>.TooManyRows()`
   past the limit, then load and commit. Count every row the response ships: an FDA search counts
   packages, then prices within what's left. The limit is `SearchLimits.MaxRows`, passed from
   the service.
5. **Return `LimitedRows<T>`, never a `null`.** The endpoint calls `TryGetRows` and, on a
   refusal, returns `SearchErrors.TooManyRows()` (a 422 with `code: "too-many-rows"`; pass
   `canPickLabeler` only where a Labeler pick narrows the load).
6. **Every `ILIKE` on a term goes through `LikePattern`:**
   `EF.Functions.ILike(column, LikePattern.Contains(term), LikePattern.EscapeCharacter)`. Never
   build a pattern by interpolating a term: `_____` passes the minimum length and matches every
   row.
7. **Filter `DelistedAt == null`** on every FDA product and package the query reads.
8. **Take a `CancellationToken`** in the endpoint and pass it through the service to every
   `*Async` call in the repository, so a search the client abandons stops running.
9. **Caching, if the search is cached:** read with `TryGetValue` and write with
   `_cache.SetList(key, list, duration)` (`Data/CacheExtensions.cs`) in the same method. The cache
   has a `SizeLimit` in rows, so a `Set` without a `Size` throws. The key is its own `CacheKeys`
   entry built from every parameter (a shared key serves one list as another), and the duration
   is a `CacheDuration`. Cache only a result within the limit. `NadacRepository`'s search reads the
   cache but leaves writing it to `CacheWarmingService` (in the backlog); don't copy that.
10. **Show the refusal in the client** as `TooManyRowsNotice` above the results, not a toast:
    the client's API call throws an `ApiError`, `isTooManyRows` (`library/apiErrors.ts`) picks it
    out, and the search page renders the server's `message` (in the results, or above a custom
    layout). Add the request and response wire
    types to `client/src/api/types.ts`, converting date strings to `Date`.

Layering: the endpoint parses and validates through the service, the service holds the logic, and
the repository holds the query. NADAC NDCs are stored without leading zeros, and an FDA query
joins prices on `NdcPackageCodeStripped`; see the root's [data rules](../../../AGENTS.md#data-rules-for-every-layer).

## Checks

- `dotnet build` in `server/`, and `dotnet test` in `server.Tests/` (the search rule's shared
  cases). Then try the endpoint in Swagger (`/swagger`) or with the client: a valid search, one
  under the minimum (400), one of only spaces at or past the minimum length (400, not a search of
  everything), a generic-only term such as `tablet` (400), one past `MaxRows` (422
  `too-many-rows`), and a term with `%` or `_` that matches only itself.
- Read the server's console output while searching and confirm no term appears in it.
- In the client, `npm run lint` and `npm test`, and in the browser confirm the refusal shows as
  the notice above the results.
