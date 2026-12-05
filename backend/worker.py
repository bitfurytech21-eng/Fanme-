import os
import shutil
import subprocess
import time
from pathlib import Path

from redis import Redis
from rq import Queue, Worker, get_current_job

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
INPUT_DIR = Path(os.getenv("LIVEPORTRAIT_INPUT_DIR", os.getenv("PERSONALIVE_INPUT_DIR", "/tmp/liveportrait-inputs")))
OUTPUT_DIR = Path(os.getenv("LIVEPORTRAIT_OUTPUT_DIR", os.getenv("PERSONALIVE_OUTPUT_DIR", "/tmp/liveportrait-outputs")))
RETENTION_SECONDS = int(os.getenv("LIVEPORTRAIT_RETENTION_SECONDS", os.getenv("PERSONALIVE_RETENTION_SECONDS", str(7 * 24 * 3600))))


def get_redis_queue() -> Queue:
    return Queue("liveportrait_jobs", connection=Redis.from_url(REDIS_URL))


def run_offline_animation_job(
    job_id: str,
    project_id: str,
    user_id: str,
    fps: int,
    resolution: str,
    motion_scale: float,
    reference_path: str,
    driving_path: str,
) -> dict:
    job = get_current_job()
    if job is not None:
        job.meta["progress"] = 10
        job.save_meta()

    source_dir = Path(os.getenv("LIVEPORTRAIT_SOURCE_DIR", "/opt/LivePortrait")).resolve()
    weights_dir = Path(os.getenv("LIVEPORTRAIT_WEIGHTS_DIR", str(source_dir / "pretrained_weights"))).resolve()
    script = source_dir / "inference.py"
    reference = Path(reference_path).resolve()
    driving = Path(driving_path).resolve()

    if not script.is_file():
        raise RuntimeError(f"Official LivePortrait inference.py was not found: {script}")
    if not reference.is_file() or reference.stat().st_size == 0:
        raise RuntimeError("The uploaded reference image is missing or empty.")
    if not driving.is_file() or driving.stat().st_size == 0:
        raise RuntimeError("The uploaded driving video is missing or empty.")
    if not weights_dir.is_dir():
        raise RuntimeError(f"LivePortrait pretrained weights directory was not found: {weights_dir}")

    # The official -o/--output-dir argument expects a directory, not an MP4 filename.
    job_output_dir = OUTPUT_DIR / job_id
    if job_output_dir.exists():
        shutil.rmtree(job_output_dir)
    job_output_dir.mkdir(parents=True, exist_ok=True)

    command = [
        os.getenv("PYTHON_EXECUTABLE", "python3"),
        str(script),
        "-s", str(reference),
        "-d", str(driving),
        "-o", str(job_output_dir),
    ]
    if os.getenv("LIVEPORTRAIT_DEVICE", "cuda").strip().lower() == "cpu":
        # The upstream CPU execution option is documented as work in progress.
        command.append("--flag_force_cpu")

    if job is not None:
        job.meta["progress"] = 20
        job.save_meta()

    env = os.environ.copy()
    env["LIVEPORTRAIT_WEIGHTS_DIR"] = str(weights_dir)
    try:
        result = subprocess.run(
            command,
            cwd=str(source_dir),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=int(os.getenv("LIVEPORTRAIT_JOB_TIMEOUT_SECONDS", "3600")),
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("LivePortrait inference exceeded the configured job timeout.") from exc

    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "LivePortrait inference failed.")[-4000:]
        raise RuntimeError(detail)

    generated_files = [
        path for path in job_output_dir.rglob("*.mp4")
        if path.is_file() and path.stat().st_size > 0
    ]
    if not generated_files:
        raise RuntimeError(
            "LivePortrait exited successfully but did not create a non-empty MP4. "
            f"Check the worker logs. Output: {job_output_dir}"
        )

    generated = max(generated_files, key=lambda path: path.stat().st_mtime)
    final_output = OUTPUT_DIR / f"{job_id}.mp4"
    if final_output.exists():
        final_output.unlink()
    generated.replace(final_output)

    if job is not None:
        job.meta["progress"] = 100
        job.save_meta()

    # fps, resolution and motion_scale are retained for API compatibility; this
    # official CLI invocation does not apply them as output transformation flags.
    return {
        "job_id": job_id,
        "project_id": project_id,
        "user_id": user_id,
        "requested_fps": fps,
        "requested_resolution": resolution,
        "requested_motion_scale": motion_scale,
        "engine": "LivePortrait",
        "output_path": str(final_output),
        "status": "finished",
    }


def cleanup_expired_artifacts() -> int:
    cutoff = time.time() - RETENTION_SECONDS
    removed = 0
    for target_dir in (OUTPUT_DIR, INPUT_DIR):
        if not target_dir.exists():
            continue
        for item in target_dir.iterdir():
            try:
                if item.stat().st_mtime >= cutoff:
                    continue
                if item.is_dir():
                    shutil.rmtree(item)
                else:
                    item.unlink(missing_ok=True)
                removed += 1
            except OSError:
                continue
    return removed


if __name__ == "__main__":
    connection = Redis.from_url(
        REDIS_URL,
        socket_connect_timeout=5,
        socket_timeout=5,
        health_check_interval=30,
    )
    max_attempts = int(os.getenv("REDIS_STARTUP_ATTEMPTS", "24"))
    retry_seconds = float(os.getenv("REDIS_STARTUP_RETRY_SECONDS", "5"))
    for attempt in range(1, max_attempts + 1):
        try:
            connection.ping()
            break
        except Exception as exc:
            if attempt >= max_attempts:
                raise RuntimeError(
                    f"Redis did not become available after {max_attempts} attempts."
                ) from exc
            print(
                f"Redis is not ready (attempt {attempt}/{max_attempts}); "
                f"retrying in {retry_seconds:g} seconds.",
                flush=True,
            )
            time.sleep(retry_seconds)

    worker = Worker(["liveportrait_jobs"], connection=connection)
    worker.work()
