import unittest

from fastapi.testclient import TestClient

from api_server import app


class DuplicateCheckApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()

    def test_returns_component_scores_and_ranks_candidates(self):
        response = self.client.post(
            "/api/duplicates/check",
            json={
                "name": "សុខ ដារ៉ា",
                "candidates": ["Sok Dara", "Sokh Dara", "Sok Sara"],
            },
        )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["bestMatch"], "Sok Dara")
        self.assertEqual(
            body["results"],
            [
                {
                    "candidate": "Sok Dara",
                    "spelling": 100,
                    "variant": 89,
                    "phonetic": 100,
                    "score": 100,
                    "matchedBy": "spelling",
                    "decision": "likely_match",
                },
                {
                    "candidate": "Sokh Dara",
                    "spelling": 89,
                    "variant": 100,
                    "phonetic": 100,
                    "score": 100,
                    "matchedBy": "variant",
                    "decision": "likely_match",
                },
                {
                    "candidate": "Sok Sara",
                    "spelling": 88,
                    "variant": 78,
                    "phonetic": 88,
                    "score": 88,
                    "matchedBy": "similarity",
                    "decision": "likely_match",
                },
            ],
        )

    def test_returns_null_scores_when_names_have_no_romanized_content(self):
        response = self.client.post(
            "/api/duplicates/check",
            json={"name": "???", "candidates": ["!!!"]},
        )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIsNone(body["bestMatch"])
        self.assertEqual(body["results"][0]["score"], None)
        self.assertEqual(body["results"][0]["decision"], "unavailable")


if __name__ == "__main__":
    unittest.main()
