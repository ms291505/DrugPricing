using DrugPricing.Constants;
using DrugPricing.Data;
using DrugPricing.Data.Repositories;
using Microsoft.Extensions.Caching.Memory;

namespace DrugPricing.Services;

public class CacheWarmingService : IHostedService
{
  private readonly IServiceScopeFactory _scopeFactory;

  public CacheWarmingService(IServiceScopeFactory scopeFactory)
  {
    _scopeFactory = scopeFactory;
  }

  public async Task StartAsync(CancellationToken cancellationToken)
  {
    using var scope = _scopeFactory.CreateScope();
    var nadacRepo = scope.ServiceProvider.GetRequiredService<INadacRepository>();
    var cache = scope.ServiceProvider.GetRequiredService<IMemoryCache>();
    var nadacService = scope.ServiceProvider.GetRequiredService<NadacService>();

    await WarmAsOfDates(nadacRepo, cancellationToken);
    // The repositories cache the labeler groups and name lists themselves.
    var fdaService = scope.ServiceProvider.GetRequiredService<FdaProductService>();
    await fdaService.ListLabelerGroupsAsync(cancellationToken);
    await scope.ServiceProvider.GetRequiredService<SearchRulesService>().GetWordSetsAsync(cancellationToken);
    await nadacService.ListNamesAsync(cancellationToken);
    await fdaService.ListNamesAsync(cancellationToken);
    await WarmDefaultSearches(nadacRepo, cache, nadacService, cancellationToken);
  }

  private async Task WarmAsOfDates(INadacRepository nadacRepo, CancellationToken cancellationToken)
  {
    // This method caches its own results.
    // TODO: Figure out where caching should live.
    await nadacRepo.ListAsOfDatesAsync(cancellationToken);
  }

  private async Task WarmDefaultSearches(
    INadacRepository nadacRepo,
    IMemoryCache cache,
    NadacService nadacService,
    CancellationToken cancellationToken
  )
  {
    // Every warmed term is a drug name, so each is searchable under the generic-word rule
    // (Constants/SearchRules.cs). A term that weren't would be refused by the endpoint.
    List<string> searchTerms =
    [
      "wegovy",
      "ozempic",
      "rybelsus",
      "mounjaro",
      "zepbound",
      "trulicity",
      "eliquis",
      "stelara",
    ];

    var today = DateOnly.FromDateTime(DateTime.Today);

    var maxDate = await nadacService.SnapMaxSearchDateAsync(today, cancellationToken);
    var minDate = await nadacService.SnapMinSearchDateAsync(maxDate.AddYears(-1), cancellationToken);

    foreach (var searchTerm in searchTerms)
    {
      var cacheKey = CacheKeys.NadacSearch(searchTerm, "", minDate, maxDate);
      var rows = await nadacRepo.ListSearchResultsAsync(
        searchTerm,
        "",
        minDate,
        maxDate,
        SearchLimits.MaxRows,
        cancellationToken
      );
      if (rows.TryGetRows(out var prices))
        cache.SetList(cacheKey, prices, CacheDuration.Default);
    }
  }

  public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
