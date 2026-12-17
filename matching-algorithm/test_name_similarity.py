import unittest

from name_similarity import compare_names, normalize_name


class NameSimilarityTests(unittest.TestCase):
    def test_normalizes_unicode_case_and_whitespace(self):
        self.assertEqual(normalize_name("  Sok   Dara "), "sok dara")
        self.assertEqual(normalize_name("e\u0301"), normalize_name("\u00e9"))

    def test_same_script_hybrid_scoring(self):
        result = compare_names("គោស៊ុំ សារឿត", "គោស៊ុំសារឿត")
        self.assertIsNotNone(result.score)
        self.assertGreaterEqual(result.score, 80)
        self.assertEqual(result.method, "hybrid-xgboost")

    def test_homophonous_khmer_names_with_coeng_score_high(self):
        result = compare_names("មុនី រម្យ", "មុនី រុំ")
        self.assertIsNotNone(result.score)
        self.assertGreaterEqual(result.score, 90)
        self.assertEqual(result.method, "hybrid-xgboost")

    def test_known_khmer_latin_pair_uses_best_dictionary_variant(self):
        result = compare_names("សុខ ដារ៉ា", "Sokh Dara")
        self.assertEqual(result.score, 100)
        self.assertEqual(result.matched_variant, "Sokh Dara")
        self.assertEqual(result.method, "dictionary-assisted Levenshtein")
        self.assertIn("Verify this candidate", result.explanation)
        self.assertIn("does not establish identity", result.explanation)

    def test_cross_script_khmer_latin_scored_by_hybrid_xgboost(self):
        result = compare_names("គោស៊ុំ សារឿត", "Koh Som Saroeut")
        self.assertIsNotNone(result.score)
        self.assertGreaterEqual(result.score, 70)
        self.assertEqual(result.method, "hybrid-xgboost")
        self.assertIn("does not establish identity", result.explanation)

    def test_swapped_name_order_and_honorifics_score_high(self):
        swapped = compare_names("Veng Sakhon", "Sakhon Veng")
        self.assertIsNotNone(swapped.score)
        self.assertGreaterEqual(swapped.score, 80)

        honorific = compare_names("លោក សុខ ដារ៉ា", "Sok Dara")
        self.assertIsNotNone(honorific.score)
        self.assertGreaterEqual(honorific.score, 80)

    def test_hard_negative_scores_low(self):
        result = compare_names("គោស៊ុំ សារឿត", "Kong Som Eun")
        self.assertIsNotNone(result.score)
        self.assertLess(result.score, 50)

    def test_empty_input_has_no_score(self):
        result = compare_names("", "Sok Dara")
        self.assertIsNone(result.score)
        self.assertIn("Enter both names", result.explanation)


if __name__ == "__main__":
    unittest.main()
