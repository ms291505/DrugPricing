using DrugPricing.Data;
using DrugPricing.Data.Repositories;
using DrugPricing.Endpoints;
using DrugPricing.Models;
using DrugPricing.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.Extensions.Caching.Memory;

namespace server.Tests;

/// <summary>
/// Calls the NADAC search endpoint with fake repositories, to check what it passes to the
/// generic-word rule, which the shared examples test only on its own.
/// </summary>
public class NadacSearchEndpointTests
{
  private static readonly DateOnly Date = new(2026, 11, 4);

  private static async Task<IResult> Search(string description)
  {
    var nadacRepo = new FakeNadacRepository();
    var searchRules = new SearchRulesService(
      new FakeFdaProductRepository(),
      nadacRepo,
      new MemoryCache(new MemoryCacheOptions { SizeLimit = 100_000 })
    );
    var request = new NadacSearchRequest(description, null, Date, Date);
    return await NadacPriceEndpoints.PostSearch(
      request,
      new NadacService(nadacRepo, searchRules),
      CancellationToken.None
    );
  }

  private static bool IsBadRequest(IResult result) =>
    result is IStatusCodeHttpResult { StatusCode: StatusCodes.Status400BadRequest };

  [Theory]
  [InlineData("TABLET")]
  [InlineData("  10 mg tablet ")]
  // U+212A (Kelvin sign) splits the client's words, but lowercases to an ASCII "k": checked after
  // lowercasing, "mgKmg" would be one word that names a drug.
  [InlineData("mgKmg")]
  public async Task Refuses_a_description_that_names_no_drug(string description)
  {
    Assert.True(IsBadRequest(await Search(description)));
  }

  [Fact]
  public async Task Searches_a_description_that_names_a_drug()
  {
    Assert.False(IsBadRequest(await Search("Eliquis 5 MG tablet")));
  }

  private sealed class FakeNadacRepository : INadacRepository
  {
    public Task<List<DateOnly>> ListAsOfDatesAsync(CancellationToken cancellationToken = default) =>
      Task.FromResult(new List<DateOnly> { Date });

    public Task<List<string>> ListDescriptionWordsAsync(CancellationToken cancellationToken = default) =>
      Task.FromResult(new List<string> { "eliquis", "tablet" });

    public Task<List<NadacName>> ListNamesAsync(
      DateOnly lastAsOfDate, int minLength, CancellationToken cancellationToken = default
    ) => throw new NotSupportedException();

    public Task<LimitedRows<List<NadacPrice>>> ListSearchResultsAsync(
      string ndcDescription, string ndc, DateOnly minDate, DateOnly maxDate, int limit,
      CancellationToken cancellationToken = default
    ) => Task.FromResult(LimitedRows<List<NadacPrice>>.Loaded([]));

    public Task<List<NadacPrice>> ListAdvancedSearchResultsAsync(
      List<string> ndcDescriptions, DateOnly minDate, DateOnly maxDate,
      CancellationToken cancellationToken = default
    ) => throw new NotSupportedException();
  }

  private sealed class FakeFdaProductRepository : IFdaProductRepository
  {
    public Task<List<string>> ListUniqueDosageFormNamesAsync() =>
      Task.FromResult(new List<string> { "TABLET, FILM COATED" });

    public Task<List<string>> ListUniqueRouteNamesAsync() =>
      Task.FromResult(new List<string> { "ORAL" });

    public Task<List<string>> ListNameWordsAsync(CancellationToken cancellationToken = default) =>
      Task.FromResult(new List<string>());

    public Task<LimitedRows<List<FdaProductDetail>>> ListAdvancedSearchResultsAsync(
      AdvancedFdaSearchRequest request, int limit, CancellationToken cancellationToken = default
    ) => throw new NotSupportedException();

    public Task<List<LabelerGroup>> ListLabelerGroupsAsync(CancellationToken cancellationToken = default) =>
      throw new NotSupportedException();

    public Task<List<FdaName>> ListNamesAsync(int minLength, CancellationToken cancellationToken = default) =>
      throw new NotSupportedException();
  }
}
