import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import worker


class OfflineInferenceWorkerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.source = self.root / "LivePortrait"
        self.source.mkdir()
        (self.source / "inference.py").write_text("# test placeholder", encoding="utf-8")
        self.weights = self.root / "weights"
        self.weights.mkdir()
        self.reference = self.root / "portrait.jpg"
        self.reference.write_bytes(b"image")
        self.driving = self.root / "motion.mp4"
        self.driving.write_bytes(b"video")
        self.output = self.root / "outputs"
        self.output_patch = patch.object(worker, "OUTPUT_DIR", self.output)
        self.output_patch.start()
        self.addCleanup(self.output_patch.stop)

        self.env = patch.dict(os.environ, {
            "LIVEPORTRAIT_SOURCE_DIR": str(self.source),
            "LIVEPORTRAIT_WEIGHTS_DIR": str(self.weights),
            "LIVEPORTRAIT_OUTPUT_DIR": str(self.output),
        })
        self.env.start()
        self.addCleanup(self.env.stop)
        self.job_context = patch.object(worker, "get_current_job", return_value=None)
        self.job_context.start()
        self.addCleanup(self.job_context.stop)

    def tearDown(self):
        self.temp.cleanup()

    def test_uses_official_output_directory_and_moves_generated_mp4(self):
        def fake_run(command, **kwargs):
            output_dir = Path(command[command.index("-o") + 1])
            (output_dir / "portrait--motion_concat.mp4").write_bytes(b"generated video")

            class Result:
                returncode = 0
                stdout = ""
                stderr = ""
            return Result()

        with patch("subprocess.run", side_effect=fake_run) as run:
            result = worker.run_offline_animation_job(
                "job_test1234", "proj_test", "user_test", 24, "512x512", 1.0,
                str(self.reference), str(self.driving),
            )

        command = run.call_args.args[0]
        self.assertEqual(command[command.index("-o") + 1], str(self.output / "job_test1234"))
        self.assertNotIn("--device", command)
        final_file = self.output / "job_test1234.mp4"
        self.assertTrue(final_file.is_file())
        self.assertEqual(final_file.read_bytes(), b"generated video")
        self.assertEqual(result["status"], "finished")


    def test_cpu_mode_adds_upstream_force_cpu_flag(self):
        def fake_run(command, **kwargs):
            output_dir = Path(command[command.index("-o") + 1])
            (output_dir / "portrait--motion_concat.mp4").write_bytes(b"generated video")

            class Result:
                returncode = 0
                stdout = ""
                stderr = ""
            return Result()

        with patch.dict(os.environ, {"LIVEPORTRAIT_DEVICE": "cpu"}):
            with patch("subprocess.run", side_effect=fake_run) as run:
                worker.run_offline_animation_job(
                    "job_cpu1234", "proj_test", "user_test", 24, "512x512", 1.0,
                    str(self.reference), str(self.driving),
                )

        command = run.call_args.args[0]
        self.assertIn("--flag_force_cpu", command)

    def test_fails_when_cli_does_not_create_an_mp4(self):
        class Result:
            returncode = 0
            stdout = ""
            stderr = ""

        with patch("subprocess.run", return_value=Result()):
            with self.assertRaisesRegex(RuntimeError, "did not create a non-empty MP4"):
                worker.run_offline_animation_job(
                    "job_test5678", "proj_test", "user_test", 24, "512x512", 1.0,
                    str(self.reference), str(self.driving),
                )


if __name__ == "__main__":
    unittest.main()
