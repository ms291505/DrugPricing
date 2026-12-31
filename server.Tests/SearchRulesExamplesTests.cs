using System.Text.Json;
using DrugPricing.Constants;

namespace server.Tests;

public class SearchRulesExamplesTests
{
  private sealed record Case(string Term, bool Searchable);

  private sealed record Examples(string[] GenericWords, string[] WholeWords, Case[] Cases);

  private static readonly Examples Fixture = Load();

  private static Examples Load()
  {
    var path = Path.Combine(AppContext.BaseDirectory, "search-rule-examples.json");
    return JsonSerializer.Deserialize<Examples>(
      File.ReadAllText(path),
      new JsonSerializerOptions { PropertyNameCaseInsensitive = true }
    )!;
  }

  public static TheoryData<string, bool> Cases()
  {
    var data = new TheoryData<string, bool>();
    foreach (var c in Fixture.Cases)
      data.Add(c.Term, c.Searchable);
    return data;
  }

  [Theory]
  [MemberData(nameof(Cases))]
  public void IsSearchable_matches_the_shared_case(string term, bool searchable)
  {
    var generic = Fixture.GenericWords.ToHashSet();
    var whole = Fixture.WholeWords.ToHashSet();

    Assert.Equal(searchable, SearchRules.IsSearchable(term, generic, whole));
  }

  [Theory]
  [MemberData(nameof(Cases))]
  public void IsSearchable_through_SearchWordSets_matches_the_shared_case(string term, bool searchable)
  {
    var generic = Fixture.GenericWords.ToHashSet();
    var whole = Fixture.WholeWords.ToHashSet();
    var sets = new SearchWordSets(generic, whole, SearchRules.BuildGenericParts(generic));

    Assert.Equal(searchable, SearchRules.IsSearchable(term, sets));
  }

  [Fact]
  public void Fixture_generic_words_include_the_servers_fixed_list()
  {
    var missing = SearchRules.FixedGenericWords.Except(Fixture.GenericWords).ToList();

    Assert.True(
      missing.Count == 0,
      "shared/search-rule-examples.json genericWords is missing: " + string.Join(", ", missing)
    );
  }
}
