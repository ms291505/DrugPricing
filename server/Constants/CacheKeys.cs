namespace DrugPricing.Constants;

public static class CacheKeys
{
  public const string DosageFormNames = "dosage-form-names";
  public const string RouteNames = "route-names";
  public const string FdaLabelerGroups = "fda-labeler-groups";
  public const string SearchWordSets = "search-word-sets";
  public const string NadacAsOfDates = "nadac-as-of-dates";
  public const string NadacWeightLoss = "nadac-weight-loss";
  public const string NadacCancer = "nadac-cancer";
  public const string NadacBiologics = "nadac-biologics";

  /// <summary>
  /// The NADAC names as of the calendar's last date, so a load that adds a week also refreshes
  /// the names the client filters with that calendar.
  /// </summary>
  public static string NadacNames(DateOnly lastAsOfDate, int minLength) =>
    $"nadac-names-{lastAsOfDate:yyyy-MM-dd},{minLength}";

  public static string FdaNames(int minLength) => $"fda-names-{minLength}";

  public static string NadacSearch(
    string ndcDescription,
    string ndc,
    DateOnly minDate,
    DateOnly maxDate
  )
  {
    var cacheKey = $"nadac-search-{ndcDescription},{ndc},{minDate:yyyy-MM-dd},{maxDate:yyyy-MM-dd}";

    return cacheKey;
  }
}
