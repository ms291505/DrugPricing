namespace DrugPricing.Constants;

/// <summary>
/// What a search term must be to run: the length minimums and the generic-word rule. App-init
/// serves all of it as <c>searchRules</c>, and the client's <c>library/searchRules.ts</c> applies
/// the same rule, so it never sends a search the server refuses. The two must split words
/// identically; <c>shared/search-rule-examples.json</c> checks both.
/// </summary>
public static class SearchRules
{
  public const int MinNdcDescriptionLength = 5;
  public const int MinNdcLength = 5;
  public const int MaxNdcLength = 11;
  public const int MinFdaNameLength = 5;

  /// <summary>The 400 for a term made only of generic words. Never include the term.</summary>
  public const string BlockedTermMessage = "Include a drug name in your search.";

  /// <summary>
  /// Generic words that the FDA dosage forms and routes don't supply. The client's autocomplete
  /// <c>STRENGTH_UNITS</c> (<c>library/drugNames.ts</c>) parses strengths for matching; each of
  /// its alphanumeric units must also be here or in the FDA words.
  /// </summary>
  /// <remarks>
  /// OTC label words such as "relief", "allergy", "pain", "gas", "child", "children", "childrens",
  /// "adult", "day", "night", and "rlf" are deliberately absent (decided 2026-12-10): they say what
  /// a product treats, and they narrow a search ("allergy relief" finds 13 drugs). Don't add them.
  /// "sodium", "sod", "potassium", "calcium", "fe", and "mag" name drugs, so they stay out too.
  /// </remarks>
  public static readonly IReadOnlyList<string> FixedGenericWords =
  [
    // NADAC abbreviations of forms and routes. Many are parts of FDA words, and are listed so
    // they don't land in the whole-word exceptions.
    "tab", "tabs", "tb", "cap", "caps", "cp", "susp", "sus", "suspen", "soln", "sol", "solu",
    "odt", "chew", "caplet", "softgel", "packet", "pack", "vial", "vl", "syringe", "pen", "inj",
    "inject", "injec", "eye", "ear", "drop", "syr", "oint", "ointm", "oin", "powd", "liq", "conc",
    "supp", "suppos", "supposit", "ophth", "vag", "inh", "inhal", "spr", "eff", "effer", "elix",
    "ft", "sl", "aer", "aero", "dis", "gran", "pow", "loz", "lot", "nas", "solub",
    // Truncations NADAC descriptions end with, found whole in the data.
    "concent", "hydrochlorid", "succinat", "ointmen", "powde", "shampo", "liqui", "topica", "recta",
    // Release words not in the FDA set ("extended" and "delayed" are).
    "release", "rel", "er", "xr", "sr", "dr", "ec", "hr", "xl", "la", "cr", "ir", "ext", "xt",
    "xten", "xtend", "del", "delay",
    // Salt suffixes only: they say which salt, never which drug.
    "hcl", "hydrochloride", "hbr", "hydrobromide", "succ", "succinate", "fumarate", "mesylate",
    "tartrate", "maleate", "besylate", "sulfate", "acetate", "hyclate",
    // Units.
    "mg", "mcg", "ml", "g", "gm", "gram", "meq", "unit", "units", "iu",
    // Store brands name no drug.
    "gnp", "qc", "hm", "gs", "sm",
  ];

  /// <summary>
  /// Splits a term into words: lowercased, split on every character that isn't an ASCII letter or
  /// digit, empty words dropped. The client's <c>splitWords</c> does the same.
  /// </summary>
  public static IEnumerable<string> SplitWords(string term)
  {
    var start = -1;
    for (var i = 0; i <= term.Length; i++)
    {
      var isWordChar = i < term.Length && char.IsAsciiLetterOrDigit(term[i]);
      if (isWordChar && start < 0)
        start = i;
      else if (!isWordChar && start >= 0)
      {
        yield return term[start..i].ToLowerInvariant();
        start = -1;
      }
    }
  }

  /// <summary>
  /// Whether a term names a drug: at least one of its words is not generic. A term with no words,
  /// such as "_____", is not searchable.
  /// </summary>
  public static bool IsSearchable(
    string term,
    IReadOnlySet<string> genericWords,
    IReadOnlySet<string> wholeWords
  ) => SplitWords(term).Any(word => !IsGenericWord(word, genericWords, wholeWords));

  /// <summary><see cref="IsSearchable(string, IReadOnlySet{string}, IReadOnlySet{string})"/> with
  /// the parts of generic words built once, for checking many terms.</summary>
  public static bool IsSearchable(string term, SearchWordSets sets) =>
    SplitWords(term)
      .Any(word => !IsGenericWord(word, sets.GenericWords, sets.WholeWords, sets.GenericParts.Contains));

  /// <summary>
  /// A word is generic when it is all digits, a generic word, digits followed by a generic word
  /// ("10mg"), or part of a generic word that isn't a whole-word exception ("ablet"): description
  /// search is a contains match, so "ablet" finds what "tablet" does.
  /// </summary>
  public static bool IsGenericWord(
    string word,
    IReadOnlySet<string> genericWords,
    IReadOnlySet<string> wholeWords
  ) => IsGenericWord(word, genericWords, wholeWords, w => IsPartOfGenericWord(w, genericWords));

  private static bool IsGenericWord(
    string word,
    IReadOnlySet<string> genericWords,
    IReadOnlySet<string> wholeWords,
    Func<string, bool> isPartOfGenericWord
  )
  {
    if (word.All(char.IsAsciiDigit) || genericWords.Contains(word))
      return true;

    var letters = word.TrimStart("0123456789".ToCharArray());
    if (letters.Length < word.Length && genericWords.Contains(letters))
      return true;

    return !wholeWords.Contains(word) && isPartOfGenericWord(word);
  }

  /// <summary>
  /// The generic words: each FDA dosage form and route split into words, plus
  /// <see cref="FixedGenericWords"/>.
  /// </summary>
  public static HashSet<string> BuildGenericWords(
    IEnumerable<string?> dosageFormNames,
    IEnumerable<string?> routeNames
  )
  {
    var words = new HashSet<string>(FixedGenericWords);
    foreach (var name in dosageFormNames.Concat(routeNames))
    {
      if (name is not null)
        words.UnionWith(SplitWords(name));
    }
    return words;
  }

  /// <summary>
  /// The whole-word exceptions: words found whole in NADAC descriptions or FDA names that are part
  /// of a generic word without being generic, such as "integra" (in "disintegrating") and
  /// "chloride" (in "hydrochloride"). They stay searchable.
  /// </summary>
  public static HashSet<string> BuildWholeWords(
    IEnumerable<string> dataWords,
    IReadOnlySet<string> genericWords
  )
  {
    var parts = BuildGenericParts(genericWords);
    var words = new HashSet<string>();
    foreach (var word in dataWords)
    {
      if (
        word.Length > 0
        && !word.All(char.IsAsciiDigit)
        && !genericWords.Contains(word)
        && parts.Contains(word)
      )
        words.Add(word);
    }
    return words;
  }

  /// <summary>Every proper substring of a generic word, so a part can be looked up.</summary>
  public static HashSet<string> BuildGenericParts(IReadOnlySet<string> genericWords)
  {
    var parts = new HashSet<string>();
    foreach (var generic in genericWords)
    {
      for (var start = 0; start < generic.Length; start++)
      {
        for (var end = start + 1; end <= generic.Length; end++)
        {
          if (end - start < generic.Length)
            parts.Add(generic[start..end]);
        }
      }
    }
    return parts;
  }

  private static bool IsPartOfGenericWord(string word, IReadOnlySet<string> genericWords) =>
    genericWords.Any(generic => generic.Length > word.Length && generic.Contains(word, StringComparison.Ordinal));
}

/// <summary>
/// The generic words, their whole-word exceptions, and every part of a generic word, built once
/// per cache lifetime by <c>SearchRulesService</c>.
/// </summary>
public sealed record SearchWordSets(
  IReadOnlySet<string> GenericWords,
  IReadOnlySet<string> WholeWords,
  IReadOnlySet<string> GenericParts
)
{
  public static SearchWordSets Build(
    IEnumerable<string?> dosageFormNames,
    IEnumerable<string?> routeNames,
    IEnumerable<string> dataWords
  )
  {
    var generic = SearchRules.BuildGenericWords(dosageFormNames, routeNames);
    return new SearchWordSets(
      generic,
      SearchRules.BuildWholeWords(dataWords, generic),
      SearchRules.BuildGenericParts(generic)
    );
  }
}
