using DrugPricing.Models;

namespace DrugPricing.Data.Repositories;

public interface INadacRepository
{
  /// <summary>
  /// Returns all distinct NADAC as-of dates in ascening order.
  /// </summary>
  Task<List<DateOnly>> ListAsOfDatesAsync(CancellationToken cancellationToken = default);

  /// <summary>
  /// Every distinct word of every description, split as <c>SearchRules.SplitWords</c> splits a
  /// term. Not cached: <c>SearchRulesService</c> caches what it builds from them.
  /// </summary>
  Task<List<string>> ListDescriptionWordsAsync(CancellationToken cancellationToken = default);

  /// <summary>
  /// Every description search matches, at least the search's minimum length, with its NDC count
  /// and price dates. Cached for <see cref="Constants.CacheDuration.Reference"/> under the
  /// calendar's <paramref name="lastAsOfDate"/>, so a newer calendar reads fresh names.
  /// </summary>
  Task<List<NadacName>> ListNamesAsync(
    DateOnly lastAsOfDate,
    int minLength,
    CancellationToken cancellationToken = default
  );

  /// <summary>
  /// Returns all NADAC prices within specified date range matching a search term, or
  /// "too many rows" without loading any when more than <paramref name="limit"/> match.
  /// </summary>
  Task<LimitedRows<List<NadacPrice>>> ListSearchResultsAsync(
    string ndcDescription,
    string ndc,
    DateOnly minDate,
    DateOnly maxDate,
    int limit,
    CancellationToken cancellationToken = default
  );

  /// <summary>
  /// Returns all NADAC prices within a specified date range for each search term.
  /// </summary>
  Task<List<NadacPrice>> ListAdvancedSearchResultsAsync(
    List<string> ndcDescriptions,
    DateOnly minDate,
    DateOnly maxDate,
    CancellationToken cancellationToken = default
  );
}
