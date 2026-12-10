using DrugPricing.Constants;
using DrugPricing.Data;
using DrugPricing.Data.Repositories;

namespace DrugPricing.Services;

public class NadacService
{
  private readonly INadacRepository _nadacRepo;
  private readonly SearchRulesService _searchRules;

  public NadacService(INadacRepository nadacRepo, SearchRulesService searchRules)
  {
    _nadacRepo = nadacRepo;
    _searchRules = searchRules;
  }

  public async Task<DateOnly> SnapMinSearchDateAsync(DateOnly minDate, CancellationToken cancellationToken = default)
  {
    var asOfDates = await _nadacRepo.ListAsOfDatesAsync(cancellationToken);

    var certainMinDate = asOfDates.LastOrDefault(d => d <= minDate);
    if (certainMinDate == default)
    {
      certainMinDate = asOfDates.First();
    }

    return certainMinDate;
  }

  public async Task<DateOnly> SnapMaxSearchDateAsync(DateOnly maxDate, CancellationToken cancellationToken = default)
  {
    var asOfDates = await _nadacRepo.ListAsOfDatesAsync(cancellationToken);

    var certainMaxDate = asOfDates.FirstOrDefault(d => d >= maxDate);
    if (certainMaxDate == default)
    {
      certainMaxDate = asOfDates.Last();
    }

    return certainMaxDate;
  }

  public async Task<(DateOnly firstDate, DateOnly lastDate)> AsOfDateRangeAsync()
  {
    var asOfDates = await _nadacRepo.ListAsOfDatesAsync();

    return (asOfDates.Min(), asOfDates.Max());
  }

  /// <summary>
  /// Every description long enough to search, and every as-of date in ascending order, which the
  /// client snaps the search window to before filtering names. The calendar is read first and the
  /// names are cached under its last date, so the names are never older than the calendar sent
  /// with them: after a weekly load, the latest week has suggestions once the calendar shows it.
  /// Descriptions the generic-word rule blocks are left out after the cached list is read, so a
  /// reload of the FDA words needs no new names cache key.
  /// </summary>
  public async Task<(List<NadacName> names, List<DateOnly> asOfDates)> ListNamesAsync(
    CancellationToken cancellationToken = default
  )
  {
    var asOfDates = await _nadacRepo.ListAsOfDatesAsync(cancellationToken);
    if (asOfDates.Count == 0)
      return ([], asOfDates);

    var names = await _nadacRepo.ListNamesAsync(
      asOfDates[^1],
      SearchRules.MinNdcDescriptionLength,
      cancellationToken
    );
    var sets = await _searchRules.GetWordSetsAsync(cancellationToken);
    return (names.Where(n => SearchRules.IsSearchable(n.Name, sets)).ToList(), asOfDates);
  }

  public bool ValidateNdcDescription(string ndcDescription)
  {
    return (ndcDescription.Length >= SearchRules.MinNdcDescriptionLength);
  }

  /// <summary>Whether a normalized description names a drug (<see cref="SearchRules"/>).</summary>
  public Task<bool> IsSearchableDescriptionAsync(
    string ndcDescription,
    CancellationToken cancellationToken = default
  ) => _searchRules.IsSearchableAsync(ndcDescription, cancellationToken);

  /// <summary>
  /// The stored form of an NDC search without dashes, as the client's <c>toStoredNadacNdc</c>
  /// makes it: trimmed, without leading zeros. NADAC stores NDCs that way.
  /// </summary>
  public string NormalizeNdc(string ndc)
  {
    return ndc.Trim().TrimStart('0');
  }

  /// <summary>Checks a normalized NDC (<see cref="NormalizeNdc"/>): 5 to 11 ASCII digits.</summary>
  public bool ValidateNdc(string normalizedNdc)
  {
    return normalizedNdc.Length >= SearchRules.MinNdcLength
      && normalizedNdc.Length <= SearchRules.MaxNdcLength
      && normalizedNdc.All(char.IsAsciiDigit);
  }

  public async Task<LimitedRows<NadacSearchResult>> ListSearchResultsAsync(
    string ndcDescription,
    string ndc,
    DateOnly minDate,
    DateOnly maxDate,
    CancellationToken cancellationToken = default
  )
  {
    List<string> notices = [];
    List<NadacSearchResult.Predicate> predicates = [];

    predicates.Add(
      new NadacSearchResult.Predicate
      {
        Field = "ndcDescription",
        Operator = "Like",
        Value = ndcDescription,
      }
    );

    predicates.Add(
      new NadacSearchResult.Predicate
      {
        Field = "ndc",
        Operator = "Like",
        Value = ndc,
      }
    );

    var certainMinDate = await SnapMinSearchDateAsync(minDate, cancellationToken);
    if (certainMinDate > minDate)
      notices.Add("minDate replaced with the first availabile date in data.");

    predicates.Add(
      new NadacSearchResult.Predicate
      {
        Field = "minDate",
        Operator = ">=",
        Value = $"{certainMinDate:yyyy-MM-dd}",
      }
    );

    var certainMaxDate = await SnapMaxSearchDateAsync(maxDate, cancellationToken);
    if (certainMaxDate == default)
      notices.Add("maxDate replaced with the last available date in the data.");

    predicates.Add(
      new NadacSearchResult.Predicate
      {
        Field = "maxDate",
        Operator = "<=",
        Value = $"{certainMaxDate:yyyy-MM-dd}",
      }
    );

    var rows = await _nadacRepo.ListSearchResultsAsync(
      ndcDescription,
      ndc,
      certainMinDate,
      certainMaxDate,
      SearchLimits.MaxRows,
      cancellationToken
    );

    return rows.Map(data => new NadacSearchResult
    {
      Notices = notices,
      Predicates = predicates,
      Data = data,
    });
  }
}
