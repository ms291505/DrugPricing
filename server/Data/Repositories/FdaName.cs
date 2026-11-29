namespace DrugPricing.Data.Repositories;

/// <summary>
/// One priced FDA brand or generic name, lower-cased and trimmed, for the client's Brand name and
/// Generic name suggestions.
/// </summary>
public record FdaName
{
  /// <summary><c>brand</c> (<c>ProprietaryName</c>) or <c>generic</c> (<c>NonProprietaryName</c>).</summary>
  public required string Field { get; init; }

  /// <summary>A display form: the least of its trimmed spellings.</summary>
  public required string Name { get; init; }

  /// <summary>Its active products, priced or not, for ranking.</summary>
  public int ProductCount { get; init; }

  /// <summary>Has a prescription (not OTC) product with a priced package.</summary>
  public bool HasRx { get; init; }
}
