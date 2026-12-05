import os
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


def run_offline_animation_job(job_id: str, project_id: str, user_id: str, fps: int, resolution: str, motion_scale: float, reference_path: str, driving_path: str) -> dict:
    import cv2
    import subprocess

    job = get_current_job()
    if job is not None:
        job.meta["progress"] = 15
        job.save_meta()

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    output_file = OUTPUT_DIR / f"{job_id}.mp4"

    # Decode the uploaded driving video and run the LivePortrait pipeline frame-by-frame.
    source_dir = Path(os.getenv("LIVEPORTRAIT_SOURCE_DIR", "/opt/LivePortrait")).resolve()
    weights_dir = Path(os.getenv("LIVEPORTRAIT_WEIGHTS_DIR", "./pretrained_weights")).resolve()
    if not source_dir.exists() or not weights_dir.exists():
        raise RuntimeError("LivePortrait source or pretrained weights are not installed.")

    script = source_dir / "inference.py"
    if not script.exists():
        raise RuntimeError("LivePortrait official inference.py was not found in the source directory.")

    command = [
        "python3", str(script),
        "-s", str(reference_path),
        "-d", str(driving_path),
        "-o", str(output_file),
        "--device", "cuda",
    ]
    env = os.environ.copy()
    env["LIVEPORTRAIT_WEIGHTS_DIR"] = str(weights_dir)
    result = subprocess.run(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=3600)
    if result.returncode != 0:
        raise RuntimeError(result.stderr[-4000:] or "LivePortrait offline synthesis failed.")

    if not output_file.exists():
        raise RuntimeError("LivePortrait synthesis completed without producing an MP4 artifact.")

    if job is not None:
        job.meta["progress"] = 100
        job.save_meta()

    return {"job_id": job_id, "project_id": project_id, "user_id": user_id, "fps": fps, "resolution": resolution, "motion_scale": motion_scale, "engine": "LivePortrait", "output_path": str(output_file), "status": "finished"}


def cleanup_expired_artifacts() -> int:
    cutoff = time.time() - RETENTION_SECONDS
    removed = 0
    for target_dir in (OUTPUT_DIR, INPUT_DIR):
        if not target_dir.exists():
            continue
        for item in target_dir.glob("*"):
            if item.is_file() and item.stat().st_mtime < cutoff:
                item.unlink(missing_ok=True)
                removed += 1
    return removed


if __name__ == "__main__":
    worker = Worker(["liveportrait_jobs"], connection=Redis.from_url(REDIS_URL))
    worker.work()
