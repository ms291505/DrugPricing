using DrugPricing.Constants;

namespace server.Tests;

public class SearchWordListTests
{
  [Fact]
  public void SplitWords_lowercases_and_splits_on_non_alphanumerics()
  {
    Assert.Equal(
      ["0", "9", "saline", "10", "mg"],
      SearchRules.SplitWords("0.9%Saline, 10-MG")
    );
  }

  [Fact]
  public void BuildGenericWords_splits_dosage_forms_and_routes_into_lowercase_words()
  {
    var words = SearchRules.BuildGenericWords(["TABLET, FILM COATED"], ["ORAL", "SUBLINGUAL"]);

    foreach (var word in new[] { "tablet", "film", "coated", "oral", "sublingual" })
      Assert.Contains(word, words);
  }

  [Fact]
  public void BuildGenericWords_merges_in_the_fixed_list()
  {
    var words = SearchRules.BuildGenericWords([], []);

    foreach (var word in new[] { "tab", "hcl", "gnp" })
      Assert.Contains(word, words);
  }

  [Fact]
  public void BuildGenericWords_ignores_null_names()
  {
    var words = SearchRules.BuildGenericWords([null, "CAPSULE"], [null]);

    Assert.Contains("capsule", words);
  }

  [Theory]
  [InlineData("sodium")]
  [InlineData("potassium")]
  [InlineData("calcium")]
  public void Drug_names_are_never_generic(string word)
  {
    Assert.DoesNotContain(word, SearchRules.FixedGenericWords);
    Assert.DoesNotContain(word, SearchRules.BuildGenericWords(["TABLET"], ["ORAL"]));
  }

  [Theory]
  [InlineData("relief")]
  [InlineData("allergy")]
  [InlineData("pain")]
  public void Label_words_are_not_in_the_fixed_list(string word)
  {
    Assert.DoesNotContain(word, SearchRules.FixedGenericWords);
  }

  [Fact]
  public void BuildWholeWords_keeps_data_words_that_are_parts_of_generic_words()
  {
    HashSet<string> generic = ["hydrochloride", "disintegrating", "transdermal", "tablet"];
    string[] dataWords = ["chloride", "integra", "transderm", "ablet", "tablet", "metformin", "123"];

    var whole = SearchRules.BuildWholeWords(dataWords, generic);

    // "ablet" is whole in the data, so the builder keeps it. That is why the server's fixed list
    // adds abbreviations found whole: listing them as generic keeps them out of this set.
    Assert.Equal(new HashSet<string> { "chloride", "integra", "transderm", "ablet" }, whole);
  }
}
