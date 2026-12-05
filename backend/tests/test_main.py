import unittest
from unittest.mock import patch

import main


class WorkerAuthenticationTests(unittest.TestCase):
    def test_missing_server_secret_fails_closed(self):
        with patch.object(main, "API_KEY", ""):
            with self.assertRaises(main.HTTPException) as raised:
                main.verify_worker_auth("Bearer any-value")
        self.assertEqual(raised.exception.status_code, 503)

    def test_missing_bearer_token_is_rejected(self):
        with patch.object(main, "API_KEY", "expected-secret"):
            with self.assertRaises(main.HTTPException) as raised:
                main.verify_worker_auth("")
        self.assertEqual(raised.exception.status_code, 401)

    def test_incorrect_bearer_token_is_rejected(self):
        with patch.object(main, "API_KEY", "expected-secret"):
            with self.assertRaises(main.HTTPException) as raised:
                main.verify_worker_auth("Bearer wrong-secret")
        self.assertEqual(raised.exception.status_code, 403)

    def test_correct_bearer_token_is_accepted(self):
        with patch.object(main, "API_KEY", "expected-secret"):
            self.assertIsNone(main.verify_worker_auth("Bearer expected-secret"))


if __name__ == "__main__":
    unittest.main()
