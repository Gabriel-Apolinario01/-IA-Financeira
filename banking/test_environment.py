import os
import unittest
from unittest.mock import patch

from .environment import finpilot_env, required_env


class FinPilotEnvironmentTest(unittest.TestCase):
    @patch.dict(os.environ, {}, clear=True)
    def test_aliases_and_missing_values(self):
        self.assertIsNone(finpilot_env("BANK_PROFILE"))
        with self.assertRaises(ValueError):
            required_env("BANK_SERVICE_SECRET")
        os.environ["LAS_BANK_PROFILE"] = "synthetic"
        self.assertEqual(required_env("BANK_PROFILE"), "synthetic")
        os.environ["FINPILOT_BANK_PROFILE"] = "synthetic"
        self.assertEqual(required_env("BANK_PROFILE"), "synthetic")
        del os.environ["LAS_BANK_PROFILE"]
        self.assertEqual(required_env("BANK_PROFILE"), "synthetic")
        os.environ["FINPILOT_BANK_PERSONAL_OWNER"] = ""
        self.assertEqual(finpilot_env("BANK_PERSONAL_OWNER", "missing"), "")

    @patch.dict(os.environ, {"LAS_BANK_SERVICE_SECRET": "test-legacy", "FINPILOT_BANK_SERVICE_SECRET": "test-current"})
    def test_conflict_does_not_disclose_values(self):
        with self.assertRaises(ValueError) as error:
            required_env("BANK_SERVICE_SECRET")
        self.assertEqual(str(error.exception), "Configuração conflitante para FINPILOT_BANK_SERVICE_SECRET e LAS_BANK_SERVICE_SECRET.")
