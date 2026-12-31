using DrugPricing.Endpoints;

namespace DrugPricing.Data.Repositories;

public interface IFdaProductRepository
{
  /// <summary>
  /// Returns the products matching the search, with their packages and prices in its dates, or
  /// "too many rows" without loading any when packages and prices together pass
  /// <paramref name="limit"/>.
  /// </summary>
  Task<LimitedRows<List<FdaProductDetail>>> ListAdvancedSearchResultsAsync(
    AdvancedFdaSearchRequest request,
    int limit,
    CancellationToken cancellationToken = default
  );

  /// <summary>
  /// Every labeler group (<see cref="LabelerGroups"/>), from each labeler spelling on each labeler
  /// code over active products. Cached for <see cref="Constants.CacheDuration.Reference"/>.
  /// </summary>
  Task<List<LabelerGroup>> ListLabelerGroupsAsync(CancellationToken cancellationToken = default);

  /// <summary>
  /// Every priced brand and generic name of active products, at least the search's minimum
  /// length. Cached for <see cref="Constants.CacheDuration.Reference"/>.
  /// </summary>
  Task<List<FdaName>> ListNamesAsync(int minLength, CancellationToken cancellationToken = default);

  Task<List<string>> ListUniqueDosageFormNamesAsync();

  /// <summary>
  /// Every distinct word of every active brand and generic name, lower-cased and split as
  /// <c>SearchRules.SplitWords</c> splits a term. Not cached: <c>SearchRulesService</c> caches
  /// what it builds from them.
  /// </summary>
  Task<List<string>> ListNameWordsAsync(CancellationToken cancellationToken = default);

  Task<List<string>> ListUniqueRouteNamesAsync();
}
