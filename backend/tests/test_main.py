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



class JobOwnershipTests(unittest.TestCase):
    def test_status_includes_job_owner_for_frontend_authorization(self):
        from unittest.mock import Mock

        job = Mock()
        job.args = ("job_test1234", "proj_test", "user_owner")
        job.get_status.return_value = "queued"
        job.meta = {}
        job.exc_info = None
        job.result = None

        with patch.object(main, "get_redis_queue") as queue_factory:
            queue_factory.return_value.fetch_job.return_value = job
            response = main.get_job_status("job_test1234")

        self.assertEqual(response["user_id"], "user_owner")

    def test_other_user_cannot_cancel_job(self):
        from unittest.mock import Mock

        job = Mock()
        job.args = ("job_test1234", "proj_test", "user_owner")
        job.get_status.return_value = "queued"

        with patch.object(main, "get_redis_queue") as queue_factory:
            queue_factory.return_value.fetch_job.return_value = job
            with self.assertRaises(main.HTTPException) as raised:
                main.control_job(
                    "job_test1234",
                    main.JobControlRequest(action="cancel", user_id="user_attacker"),
                )

        self.assertEqual(raised.exception.status_code, 404)
        job.cancel.assert_not_called()

if __name__ == "__main__":
    unittest.main()
