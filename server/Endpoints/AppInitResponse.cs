namespace DrugPricing.Endpoints;

public class AppInitResponse()
{
  public required bool Up { get; init; }
  public required DateOnly FirstNadacAsOfDate { get; init; }
  public required DateOnly LastNadacAsOfDate { get; set; }
  public required ICollection<string> RouteNames { get; set; } = [];
  public required ICollection<string> DosageFormNames { get; set; } = [];
  public required SearchRulesResponse SearchRules { get; init; }
}

/// <summary>
/// The search minimums and the generic-word rule's word lists, which the client applies so it
/// never sends a search the server refuses (<c>Constants/SearchRules.cs</c>).
/// </summary>
public record SearchRulesResponse
{
  public required int MinNdcDescriptionLength { get; init; }
  public required int MinNdcLength { get; init; }
  public required int MaxNdcLength { get; init; }
  public required int MinFdaNameLength { get; init; }
  public required IReadOnlyCollection<string> GenericWords { get; init; }
  public required IReadOnlyCollection<string> WholeWords { get; init; }
}
