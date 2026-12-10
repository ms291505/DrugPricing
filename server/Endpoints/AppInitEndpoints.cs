using DrugPricing.Constants;
using DrugPricing.Services;
using Microsoft.AspNetCore.Mvc;

namespace DrugPricing.Endpoints;

public static class AppInitEndpoints
{
  public static RouteGroupBuilder MapAppInitEndpoints(this RouteGroupBuilder api)
  {
    var appInitGroup = api.MapGroup("/app-init");

    appInitGroup.MapGet("/", GetAppInit);

    return appInitGroup;
  }

  private static async Task<IResult> GetAppInit(
    [FromServices] NadacService nadacService,
    [FromServices] FdaProductService fdaProductService,
    [FromServices] SearchRulesService searchRulesService,
    CancellationToken cancellationToken
  )
  {
    var nadacDates = await nadacService.AsOfDateRangeAsync();

    var dosageFromNames = await fdaProductService.ListUniqueDosageFormNamesAsync();
    var routeNames = await fdaProductService.ListUniqueRouteNamesAsync();
    var wordSets = await searchRulesService.GetWordSetsAsync(cancellationToken);

    var response = new AppInitResponse
    {
      Up = true,
      FirstNadacAsOfDate = nadacDates.firstDate,
      LastNadacAsOfDate = nadacDates.lastDate,
      DosageFormNames = dosageFromNames,
      RouteNames = routeNames,
      SearchRules = new SearchRulesResponse
      {
        MinNdcDescriptionLength = SearchRules.MinNdcDescriptionLength,
        MinNdcLength = SearchRules.MinNdcLength,
        MaxNdcLength = SearchRules.MaxNdcLength,
        MinFdaNameLength = SearchRules.MinFdaNameLength,
        GenericWords = wordSets.GenericWords.Order(StringComparer.Ordinal).ToList(),
        WholeWords = wordSets.WholeWords.Order(StringComparer.Ordinal).ToList(),
      },
    };

    return TypedResults.Ok(response);
  }
}
