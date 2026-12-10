using DrugPricing.Constants;
using DrugPricing.Data;
using DrugPricing.Data.Repositories;
using Microsoft.Extensions.Caching.Memory;

namespace DrugPricing.Services;

/// <summary>
/// Builds and caches the word sets the generic-word rule (<see cref="SearchRules"/>) reads: the
/// generic words from the FDA dosage forms and routes, and the whole-word exceptions from the
/// words of NADAC descriptions and FDA names. A weekly NADAC load can add a word, so the cache
/// lifetime bounds how long a new brand inside a generic word stays blocked.
/// </summary>
public class SearchRulesService
{
  private readonly IFdaProductRepository _fdaProductRepo;
  private readonly INadacRepository _nadacRepo;
  private readonly IMemoryCache _cache;

  public SearchRulesService(
    IFdaProductRepository fdaProductRepo,
    INadacRepository nadacRepo,
    IMemoryCache cache
  )
  {
    _fdaProductRepo = fdaProductRepo;
    _nadacRepo = nadacRepo;
    _cache = cache;
  }

  public async Task<SearchWordSets> GetWordSetsAsync(CancellationToken cancellationToken = default)
  {
    if (_cache.TryGetValue(CacheKeys.SearchWordSets, out SearchWordSets? cachedSets))
      return cachedSets!;

    var dosageFormNames = await _fdaProductRepo.ListUniqueDosageFormNamesAsync();
    var routeNames = await _fdaProductRepo.ListUniqueRouteNamesAsync();
    var descriptionWords = await _nadacRepo.ListDescriptionWordsAsync(cancellationToken);
    var nameWords = await _fdaProductRepo.ListNameWordsAsync(cancellationToken);

    var sets = SearchWordSets.Build(
      dosageFormNames,
      routeNames,
      descriptionWords.Concat(nameWords)
    );

    var size = sets.GenericWords.Count + sets.WholeWords.Count + sets.GenericParts.Count;
    return _cache.SetSized(CacheKeys.SearchWordSets, sets, size, CacheDuration.Reference);
  }

  /// <summary>Whether a term names a drug (<see cref="SearchRules.IsSearchable(string, SearchWordSets)"/>).</summary>
  public async Task<bool> IsSearchableAsync(string term, CancellationToken cancellationToken = default)
  {
    var sets = await GetWordSetsAsync(cancellationToken);
    return SearchRules.IsSearchable(term, sets);
  }
}
