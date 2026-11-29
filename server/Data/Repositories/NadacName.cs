namespace DrugPricing.Data.Repositories;

/// <summary>
/// One NADAC description as search matches it (<c>DrugPackages.NdcDescriptionLower</c>), with the
/// dates its NDCs were priced, for the client's Description suggestions.
/// </summary>
public record NadacName
{
  /// <summary>A display form of the description: the least of its spellings.</summary>
  public required string Name { get; init; }

  /// <summary>Its NDCs, for ranking.</summary>
  public int NdcCount { get; init; }

  public DateOnly FirstAsOfDate { get; init; }
  public DateOnly LastAsOfDate { get; init; }

  /// <summary>The first as-of date of a prescription (not OTC) price; null when it has none.</summary>
  public DateOnly? FirstRxAsOfDate { get; init; }

  /// <summary>The last as-of date of a prescription (not OTC) price; null when it has none.</summary>
  public DateOnly? LastRxAsOfDate { get; init; }
}
