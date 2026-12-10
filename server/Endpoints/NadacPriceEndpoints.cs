using DrugPricing.Constants;
using DrugPricing.Data;
using DrugPricing.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DrugPricing.Endpoints;

public static class NadacPriceEndpoints
{
  private const double TrigramsSimilarityThreshold = 0.3;
  private const string NoSearchParamsErrorMessage = "No search parameters were provided.";
  private const string InvalidNdcErrorMessage =
    "An NDC search needs 5 to 11 digits, not counting leading zeros.";

  public static RouteGroupBuilder MapNadacEndpoints(this RouteGroupBuilder api)
  {
    var nadacGroup = api.MapGroup("/nadac-prices");

    nadacGroup.MapGet("/{nadacPriceId:int}", GetById);

    // A POST, so the search terms travel in the body, never in a URL that a proxy, access log
    // or trace would record.
    nadacGroup.MapPost("/search", PostSearch);

    nadacGroup.MapGet("/advanced-search", GetWithAdvancedSearch);

    // A GET: the whole list, with nothing the user typed in it. The client matches typed text
    // against it itself.
    nadacGroup.MapGet("/names", GetNames);

    return nadacGroup;
  }

  /// <summary>Every description, for the client's Description suggestions.</summary>
  private static async Task<IResult> GetNames(
    [FromServices] NadacService nadacService,
    CancellationToken cancellationToken
  )
  {
    var (names, asOfDates) = await nadacService.ListNamesAsync(cancellationToken);
    return TypedResults.Ok(new { data = names, asOfDates });
  }

  private static async Task<IResult> GetById(int nadacPriceId, [FromServices] DrugPricingContext db)
  {
    var nadacPrice = await db
      .NadacPrices.AsNoTracking()
      .SingleOrDefaultAsync(p => p.Id == nadacPriceId);

    if (nadacPrice == null)
      return TypedResults.NotFound();

    return TypedResults.Ok(nadacPrice);
  }

  // Internal for server.Tests, which call it with fake repositories.
  internal static async Task<IResult> PostSearch(
    [FromBody] NadacSearchRequest request,
    [FromServices] NadacService nadacService,
    CancellationToken cancellationToken
  )
  {
    var (ndcDescription, ndc, minDate, maxDate) = request;

    List<NadacPriceSearchResponse.Predicate> predicates = [];

    var trimmedDescription = ndcDescription?.Trim() ?? "";

    var searchDescription = nadacService.ValidateNdcDescription(trimmedDescription)
      ? trimmedDescription.ToLower()
      : "";

    // A description long enough to search must name a drug, even when a valid NDC is also sent:
    // "tablet" isn't dropped, it's refused. The message never includes the term. Checked before
    // lowercasing, as the client does: ToLower turns some separators into letters ("mgKmg" with a
    // Kelvin sign would become one word).
    if (
      searchDescription.Length > 0
      && !await nadacService.IsSearchableDescriptionAsync(trimmedDescription, cancellationToken)
    )
      return TypedResults.BadRequest(new { message = SearchRules.BlockedTermMessage });

    // A given NDC that isn't valid is refused, not dropped. Searched in its stored form, so
    // 00003089321 finds 3089321.
    var searchNdc = "";
    if (!string.IsNullOrWhiteSpace(ndc))
    {
      searchNdc = nadacService.NormalizeNdc(ndc);
      if (!nadacService.ValidateNdc(searchNdc))
        return TypedResults.BadRequest(new { message = InvalidNdcErrorMessage });
    }

    if (string.IsNullOrWhiteSpace(searchDescription) && string.IsNullOrWhiteSpace(searchNdc))
      return TypedResults.BadRequest(new { message = NoSearchParamsErrorMessage });

    var result = await nadacService.ListSearchResultsAsync(
      searchDescription,
      searchNdc,
      minDate,
      maxDate,
      cancellationToken
    );

    if (!result.TryGetRows(out var searchResult))
      return SearchErrors.TooManyRows();

    return TypedResults.Ok(searchResult);
  }

  public static async Task<IResult> GetWithAdvancedSearch(
    [FromBody] AdvancedSearchRequest request,
    [FromServices] NadacService nadacService
  )
  {
    List<string> notices = [];
    List<NadacPriceSearchResponse.Predicate> predicates = [];

    if (request.NdcDescriptions.Count == 0 && request.Ndcs.Count == 0)
      return TypedResults.BadRequest(new { message = "No search terms included." });

    var certainMinDate = await nadacService.SnapMinSearchDateAsync(request.MinDate);
    if (certainMinDate != request.MinDate)
      notices.Add("minDate snapped to the nearest available as-of date.");

    predicates.Add(
      new NadacPriceSearchResponse.Predicate
      {
        Field = "minDate",
        Operator = ">=",
        Value = $"{certainMinDate:yyyy-MM-dd}",
      }
    );

    var certainMaxDate = await nadacService.SnapMaxSearchDateAsync(request.MaxDate);
    if (certainMaxDate != request.MaxDate)
      notices.Add("maxDate snapped to the nearest available as-of date.");

    predicates.Add(
      new NadacPriceSearchResponse.Predicate
      {
        Field = "maxDate",
        Operator = "<=",
        Value = $"{certainMaxDate:yyyy-MM-dd}",
      }
    );

    //var nadacPrices = nadacService.

    return TypedResults.Ok();
  }
}
