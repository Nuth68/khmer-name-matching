import tempfile
import unittest
from pathlib import Path

import run_t321


class RunnerTests(unittest.TestCase):
    def test_sanitize_redacts_secrets_and_bearer_tokens(self):
        result = run_t321.sanitize("password=secret123 Authorization: Bearer abc.def.ghi")
        self.assertNotIn("secret123", result)
        self.assertNotIn("abc.def.ghi", result)
        self.assertIn("[REDACTED]", result)

    def test_run_command_uses_requested_working_directory(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            result = run_t321.run_command("cwd", ["python3", "-c", "import os; print(os.getcwd())"], root / "logs", cwd=root)
            self.assertEqual(result["status"], "PASS")
            self.assertIn(str(root), (root / "logs" / "cwd.log").read_text())

    def test_route_inventory_is_not_tied_to_one_controller_path(self):
        inventory = run_t321.route_inventory()
        self.assertGreater(inventory["source_files"], 0)
        self.assertTrue(any(route.startswith("POST ") for route in inventory["routes"]))


if __name__ == "__main__":
    unittest.main()
