import unittest

from fastapi.testclient import TestClient

from api_server import app


class SimilarityApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_health_endpoint(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_compare_endpoint_returns_dictionary_result(self):
        response = self.client.post(
            "/api/compare",
            json={"firstName": "សុខ ដារ៉ា", "secondName": "Sokh Dara"},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["score"], 100)
        self.assertEqual(body["method"], "dictionary-assisted")
        self.assertEqual(body["matchedVariant"], "Sokh Dara")
        self.assertEqual(body["dictionaryEntry"], "សុខ ដារ៉ា")

    def test_v1_compare_endpoint_returns_dictionary_result(self):
        response = self.client.post(
            "/api/v1/names/compare",
            json={"firstName": "សុខ ដារ៉ា", "secondName": "Sokh Dara"},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["score"], 100)
        self.assertEqual(body["method"], "dictionary-assisted")
        self.assertEqual(body["matchedVariant"], "Sokh Dara")
        self.assertEqual(body["dictionaryEntry"], "សុខ ដារ៉ា")

    def test_v1_compare_returns_null_evidence_when_cross_script_is_unavailable(self):
        response = self.client.post(
            "/api/v1/names/compare",
            json={"firstName": "ឈ្មោះដែលមិនមាន", "secondName": "Unknown Latin"},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIsNone(body["score"])
        self.assertEqual(body["method"], "unavailable")
        self.assertIsNone(body["distance"])
        self.assertIsNone(body["maxLength"])
        self.assertIsNone(body["matchedVariant"])
        self.assertIsNone(body["variantType"])
        self.assertIsNone(body["dictionaryEntry"])

    def test_compare_endpoint_validates_missing_field(self):
        response = self.client.post("/api/compare", json={"firstName": "Sok Dara"})
        self.assertEqual(response.status_code, 422)
        self.assertIn("must both be strings", response.json()["error"])

    def test_v1_compare_accepts_names_at_maximum_length(self):
        name = "a" * 150
        response = self.client.post(
            "/api/v1/names/compare",
            json={"firstName": name, "secondName": name},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["score"], 100)

    def test_v1_compare_rejects_empty_body(self):
        response = self.client.post("/api/v1/names/compare")
        self.assertEqual(response.status_code, 422)

    def test_v1_compare_endpoint_validates_wrong_type(self):
        response = self.client.post(
            "/api/v1/names/compare",
            json={"firstName": 1, "secondName": "Sok Dara"},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("must both be strings", response.json()["error"])

    def test_v1_compare_endpoint_rejects_extra_field(self):
        response = self.client.post(
            "/api/v1/names/compare",
            json={"firstName": "A", "secondName": "B", "extra": True},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("Unexpected field", response.json()["error"])

    def test_v1_compare_endpoint_rejects_too_long_name(self):
        response = self.client.post(
            "/api/v1/names/compare",
            json={"firstName": "a" * 151, "secondName": "b"},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("at most 150", response.json()["error"])

    def test_v1_compare_rejects_empty_name(self):
        response = self.client.post(
            "/api/v1/names/compare",
            json={"firstName": "", "secondName": "Sok Dara"},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("non-empty", response.json()["error"])

    def test_v1_compare_endpoint_rejects_invalid_json(self):
        response = self.client.post(
            "/api/v1/names/compare",
            data="not-json",
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(response.status_code, 422)
        self.assertIn("valid JSON", response.json()["error"])

    def test_openapi_documents_compare_endpoints(self):
        response = self.client.get("/openapi.json")
        self.assertEqual(response.status_code, 200)
        paths = response.json()["paths"]
        self.assertIn("/api/compare", paths)
        self.assertIn("/api/v1/names/compare", paths)
        self.assertIn("/api/health", paths)
        compare_schema = response.json()["components"]["schemas"]["CompareRequest"]
        self.assertEqual(compare_schema["properties"]["firstName"]["minLength"], 1)
        self.assertEqual(compare_schema["properties"]["firstName"]["maxLength"], 150)
        result_schema = response.json()["components"]["schemas"]["CompareResponse"]
        dictionary_entry_schema = result_schema["properties"]["dictionaryEntry"]
        self.assertEqual(
            [schema.get("type") for schema in dictionary_entry_schema["anyOf"]],
            ["string", "null"],
        )


if __name__ == "__main__":
    unittest.main()
