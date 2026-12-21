import unittest

import numpy as np

from column_detection import ColumnDetector, REFERENCES, SAMPLE_REFERENCES, script_of, value_kind
from evaluate_columns import evaluate, fit_thresholds


class ColumnDetectionTest(unittest.TestCase):
    def setUp(self):
        vectors = np.eye(len(REFERENCES), dtype=np.float32)
        encodings = {text: vectors[i] for i, refs in enumerate(REFERENCES.values()) for text in refs}
        encodings.update({text: vectors[i] for i, refs in enumerate(SAMPLE_REFERENCES.values()) for text in refs})
        encodings["Bad label"] = vectors[1]
        encodings["Anne Tessier | Luc Roy"] = vectors[0]
        encodings["Anne Tessier | ចាន់ សុភា"] = vectors[0]
        encodings["ID-1 | ID-2"] = vectors[6]
        self.calls = []

        def encode(texts):
            self.calls.append(texts)
            return np.array([encodings.get(text, np.zeros(len(REFERENCES))) for text in texts])

        self.detector = ColumnDetector(encode)

    def test_scripts_and_non_name_evidence(self):
        self.assertEqual(script_of("សុខ ដារ៉ា"), "khmer")
        self.assertEqual(script_of("Éléonore Çelik"), "latin")
        self.assertEqual(script_of("Éléonore សុខ"), "mixed")
        self.assertEqual(script_of("123"), "unknown")
        self.assertEqual(script_of("佐藤"), "unknown")
        self.assertEqual(value_kind("2030-08-25"), "date_of_birth")
        self.assertEqual(value_kind("31 rue du Canal"), "address")

    def test_ranked_predictions_resolve_script_conflicts_and_require_thresholds(self):
        columns = [
            {"index": 0, "header": "Bad label", "samples": ["Anne Tessier", "Luc Roy"]},
            {"index": 1, "header": "Bad label", "samples": ["Anne Tessier", "ចាន់ សុភា"]},
            {"index": 2, "header": "Bad label", "samples": ["ID-1", "ID-2"]},
            {"index": 3, "header": "", "samples": ["Anne Tessier", "Luc Roy"]},
            {"index": 4, "header": "", "samples": []},
        ]
        latin, mixed, ids, unnamed, empty = self.detector.detect(columns)
        self.assertEqual(latin["field"], "latin_name")
        self.assertEqual(latin["predictions"][0]["headerCosine"], 1.0)
        self.assertEqual(mixed["field"], "name")
        self.assertEqual(mixed["script"], "mixed")
        self.assertFalse(ids["eligible"] and ids["field"] in ("khmer_name", "latin_name", "name"))
        self.assertFalse(latin["automatic"])
        self.assertFalse(unnamed["eligible"])
        self.assertEqual(empty["confidence"], "low")
        self.assertEqual(len(self.calls), 2)
        self.assertEqual(self.calls[1].count("Bad label"), 1)

    def test_calibration_and_held_out_error_treat_ambiguous_as_unsafe_for_auto_mapping(self):
        case = {"field": "latin_name", "policyKey": "latin_name", "eligible": True, "margin": .2, "score": .7}
        correct = [case] * 3
        self.assertIn("latin_name", fit_thresholds(correct, ["latin_name"] * 3))
        self.assertEqual(fit_thresholds(correct, ["latin_name", "latin_name", None]), {})
        result = evaluate([dict(case, automatic=True), dict(case, automatic=False)], [None, "latin_name"])
        self.assertEqual(result["incorrectAutomaticMappingRate"], 1)
        self.assertEqual(result["ambiguousColumnsAutomaticallyMapped"], 1)


if __name__ == "__main__":
    unittest.main()
