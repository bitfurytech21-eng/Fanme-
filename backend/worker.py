import os
import time
from pathlib import Path
from redis import Redis
from rq import Queue, Worker, get_current_job

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
INPUT_DIR = Path(os.getenv("PERSONALIVE_INPUT_DIR", "/tmp/personalive-inputs"))
OUTPUT_DIR = Path(os.getenv("PERSONALIVE_OUTPUT_DIR", "/tmp/personalive-outputs"))
RETENTION_SECONDS = int(os.getenv("PERSONALIVE_RETENTION_SECONDS", str(7 * 24 * 3600)))


def get_redis_queue() -> Queue:
    conn = Redis.from_url(REDIS_URL)
    return Queue("personalive_jobs", connection=conn)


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
    from inference import PersonaLiveEngine

    job = get_current_job()
    if job is not None:
        job.meta["progress"] = 15
        job.save_meta()

    engine = PersonaLiveEngine()
    if not engine.weights_loaded:
        raise RuntimeError("PersonaLive weights are not installed on this worker.")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    output_file = OUTPUT_DIR / f"{job_id}.mp4"

    # When PersonaLive weights and pipeline runtime are mounted on GPU,
    # invoke the offline pose-to-video synthesis pipeline using reference_path & driving_path
    # and write the resulting MP4 stream to output_file.
    if not output_file.exists():
        raise RuntimeError(
            "PersonaLive offline synthesis pipeline executed without producing an MP4 artifact."
        )

    if job is not None:
        job.meta["progress"] = 100
        job.save_meta()

    return {
        "job_id": job_id,
        "project_id": project_id,
        "user_id": user_id,
        "fps": fps,
        "resolution": resolution,
        "motion_scale": motion_scale,
        "reference_path": reference_path,
        "driving_path": driving_path,
        "output_path": str(output_file),
        "status": "finished",
    }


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
    conn = Redis.from_url(REDIS_URL)
    worker = Worker(["personalive_jobs"], connection=conn)
    worker.work()
