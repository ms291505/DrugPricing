using DrugPricing.Constants;
using DrugPricing.Services;
using Microsoft.AspNetCore.Mvc;

namespace DrugPricing.Endpoints;

public static class FdaProductEndpoints
{
  private const string AdvancedSearchRequiresAName = "No valid brand or generic name was provided.";
  private const string BadLabelerCodes = "The labelers sent can't be searched.";
  private const string MissingAdvancedSearchRequest = "No search parameters were provided.";

  public static RouteGroupBuilder MapFdaProductEndpoints(this RouteGroupBuilder api)
  {
    var fdaProductGroup = api.MapGroup("/fda-products");

    // A POST, so the search terms travel in the body, never in a URL that a proxy, access log
    // or trace would record.
    fdaProductGroup.MapPost("/advanced-search", PostAdvancedSearch);
    // A GET: the whole list, with nothing the user typed in it.
    fdaProductGroup.MapGet("/labelers", GetLabelers);
    // A GET for the same reason: the client matches typed names against the list itself.
    fdaProductGroup.MapGet("/names", GetNames);

    return fdaProductGroup;
  }

  private static async Task<IResult> PostAdvancedSearch(
    [FromBody] AdvancedFdaSearchRequest? request,
    [FromServices] FdaProductService fdaProductService,
    CancellationToken cancellationToken
  )
  {
    if (request is null)
      return TypedResults.BadRequest(new { message = MissingAdvancedSearchRequest });

    if (!fdaProductService.ValidateLabelerCodes(request.LabelerCodes))
      return TypedResults.BadRequest(new { message = BadLabelerCodes });

    // Validate and search with the trimmed names, so five spaces aren't a name that the
    // repository then drops, searching every product.
    var trimmedRequest = request with
    {
      ProprietaryName = request.ProprietaryName?.Trim(),
      NonProprietaryName = request.NonProprietaryName?.Trim(),
    };

    // Every name given must name a drug, even when the other is valid: the brand field filters
    // the match, so a blocked brand would otherwise filter by "tablet".
    foreach (var name in new[] { trimmedRequest.ProprietaryName, trimmedRequest.NonProprietaryName })
    {
      if (
        !string.IsNullOrEmpty(name)
        && !await fdaProductService.IsSearchableNameAsync(name, cancellationToken)
      )
        return TypedResults.BadRequest(new { message = SearchRules.BlockedTermMessage });
    }

    // Labeler codes only narrow a name search: a labeler alone is not a search (decided
    // 2026-11-27).
    if (
      !fdaProductService.ValidateNameSearch(trimmedRequest.ProprietaryName)
      && !fdaProductService.ValidateNameSearch(trimmedRequest.NonProprietaryName)
    )
      return TypedResults.BadRequest(new { message = AdvancedSearchRequiresAName });

    var result = await fdaProductService.ListAdvancedSearchResultsAsync(
      trimmedRequest,
      cancellationToken
    );

    if (!result.TryGetRows(out var searchResult))
      return SearchErrors.TooManyRows(canPickLabeler: true);

    return TypedResults.Ok(searchResult);
  }

  /// <summary>Every labeler group, for the client's Labeler field to match against.</summary>
  private static async Task<IResult> GetLabelers(
    [FromServices] FdaProductService fdaProductService,
    CancellationToken cancellationToken
  )
  {
    var groups = await fdaProductService.ListLabelerGroupsAsync(cancellationToken);
    return TypedResults.Ok(new { data = groups });
  }

  /// <summary>Every priced brand and generic name, for the client's name suggestions.</summary>
  private static async Task<IResult> GetNames(
    [FromServices] FdaProductService fdaProductService,
    CancellationToken cancellationToken
  )
  {
    var names = await fdaProductService.ListNamesAsync(cancellationToken);
    return TypedResults.Ok(new { data = names });
  }
}
