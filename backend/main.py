import os
import re
import secrets
from io import BytesIO
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile, WebSocket
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel

from liveportrait import LivePortraitEngine
from worker import INPUT_DIR, OUTPUT_DIR, get_redis_queue, run_offline_animation_job

app = FastAPI(title="Fanme LivePortrait Inference Service", version="1.2.0")
engine = LivePortraitEngine()

API_KEY = os.getenv("PERSONALIVE_API_KEY", "").strip()
SAFE_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{4,80}$")
MAX_REFERENCE_BYTES = int(os.getenv("LIVEPORTRAIT_MAX_REFERENCE_BYTES", str(20 * 1024 * 1024)))
MAX_DRIVING_BYTES = int(os.getenv("LIVEPORTRAIT_MAX_DRIVING_BYTES", str(200 * 1024 * 1024)))
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".webm"}
IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp", "application/octet-stream"}
VIDEO_MIME_TYPES = {"video/mp4", "video/quicktime", "video/x-msvideo", "video/webm", "application/octet-stream"}


def validate_safe_id(value: str, label: str = "identifier") -> str:
    if not SAFE_ID_PATTERN.fullmatch(value):
        raise HTTPException(status_code=400, detail=f"Invalid {label}.")
    return value


def verify_worker_auth(authorization: str = Header(default="")) -> None:
    # Fail closed: a missing secret must never silently expose job endpoints.
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Worker API authentication is not configured.")
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing worker Bearer token.")
    provided = authorization[len("Bearer "):].strip()
    if not secrets.compare_digest(provided, API_KEY):
        raise HTTPException(status_code=403, detail="Invalid worker API token.")


async def read_validated_upload(upload: UploadFile, kind: str) -> tuple[bytes, str]:
    filename = Path(upload.filename or "").name
    extension = Path(filename).suffix.lower()
    if kind == "image":
        allowed_extensions, allowed_mime, max_bytes = IMAGE_EXTENSIONS, IMAGE_MIME_TYPES, MAX_REFERENCE_BYTES
    else:
        allowed_extensions, allowed_mime, max_bytes = VIDEO_EXTENSIONS, VIDEO_MIME_TYPES, MAX_DRIVING_BYTES

    if extension not in allowed_extensions:
        raise HTTPException(status_code=415, detail=f"Unsupported {kind} file extension.")
    content_type = (upload.content_type or "").lower().split(";")[0].strip()
    if content_type and content_type not in allowed_mime:
        raise HTTPException(status_code=415, detail=f"Unsupported {kind} content type.")

    chunks = []
    total = 0
    while True:
        chunk = await upload.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(status_code=413, detail=f"{kind.capitalize()} exceeds the {max_bytes // (1024 * 1024)} MB upload limit.")
        chunks.append(chunk)
    payload = b"".join(chunks)
    if not payload:
        raise HTTPException(status_code=400, detail=f"The uploaded {kind} file is empty.")

    if kind == "image":
        try:
            with Image.open(BytesIO(payload)) as image:
                image.verify()
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise HTTPException(status_code=400, detail="The reference upload is not a valid supported image.") from exc

    return payload, extension


class JobControlRequest(BaseModel):
    action: str
    user_id: str


@app.get("/health")
def health():
    return engine.health()


@app.post("/v1/fuse-reference", dependencies=[Depends(verify_worker_auth)])
async def fuse_reference(
    project_id: str = Form(...),
    user_id: str = Form(...),
    reference_image: UploadFile = File(...),
):
    validate_safe_id(project_id, "project ID")
    # The current official integration uses offline CLI inference. It does not
    # expose a persistent fused-reference API, so do not claim that fusion ran.
    raise HTTPException(
        status_code=501,
        detail="Persistent reference fusion is not implemented by the official CLI integration. Use the offline animation job endpoint.",
    )


@app.post("/v1/jobs/animate", dependencies=[Depends(verify_worker_auth)])
async def enqueue_animation(
    project_id: str = Form(...),
    user_id: str = Form(...),
    fps: int = Form(24),
    resolution: str = Form("512x512"),
    motion_scale: float = Form(1.0),
    reference_image: UploadFile = File(...),
    driving_video: UploadFile = File(...),
):
    safe_project_id = validate_safe_id(project_id, "project ID")
    if fps < 1 or fps > 120:
        raise HTTPException(status_code=400, detail="fps must be between 1 and 120.")
    if not re.fullmatch(r"\d{2,4}x\d{2,4}", resolution):
        raise HTTPException(status_code=400, detail="resolution must use WIDTHxHEIGHT format.")
    if motion_scale <= 0 or motion_scale > 5:
        raise HTTPException(status_code=400, detail="motion_scale must be greater than 0 and no more than 5.")

    ref_bytes, ref_ext = await read_validated_upload(reference_image, "image")
    drv_bytes, drv_ext = await read_validated_upload(driving_video, "video")

    status = engine.health()
    if not status.get("ready", False):
        raise HTTPException(status_code=503, detail="LivePortrait worker is not ready. Check /health for missing runtime, compute provider, or model files.")

    job_id = f"job_{secrets.token_hex(8)}"
    INPUT_DIR.mkdir(parents=True, exist_ok=True)
    ref_path = (INPUT_DIR / f"{job_id}_reference{ref_ext}").resolve()
    drv_path = (INPUT_DIR / f"{job_id}_driving{drv_ext}").resolve()
    input_root = INPUT_DIR.resolve()
    if ref_path.parent != input_root or drv_path.parent != input_root:
        raise HTTPException(status_code=400, detail="Invalid job input path.")

    try:
        ref_path.write_bytes(ref_bytes)
        drv_path.write_bytes(drv_bytes)
        queue = get_redis_queue()
        queue.enqueue(
            run_offline_animation_job,
            job_id,
            safe_project_id,
            user_id,
            fps,
            resolution,
            motion_scale,
            str(ref_path),
            str(drv_path),
            job_id=job_id,
        )
    except Exception:
        ref_path.unlink(missing_ok=True)
        drv_path.unlink(missing_ok=True)
        raise

    return {"job_id": job_id, "status": "queued", "progress": 0, "engine": "LivePortrait"}


@app.get("/v1/jobs/{job_id}", dependencies=[Depends(verify_worker_auth)])
def get_job_status(job_id: str):
    safe_job_id = validate_safe_id(job_id, "job ID")
    job = get_redis_queue().fetch_job(safe_job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    rq_status = job.get_status()
    progress = 100 if rq_status == "finished" else int(job.meta.get("progress", 0))
    error = str(job.exc_info).splitlines()[-1] if rq_status == "failed" and job.exc_info else None
    owner_id = job.args[2] if len(job.args) > 2 else None
    return {
        "job_id": safe_job_id,
        "user_id": owner_id,
        "status": rq_status,
        "progress": progress,
        "error": error,
        "result": job.result,
    }


@app.get("/v1/jobs/{job_id}/output", dependencies=[Depends(verify_worker_auth)])
def download_job_output(job_id: str):
    safe_job_id = validate_safe_id(job_id, "job ID")
    output_dir = OUTPUT_DIR.resolve()
    output_file = (output_dir / f"{safe_job_id}.mp4").resolve()
    if output_file.parent != output_dir or not output_file.is_file() or output_file.stat().st_size == 0:
        raise HTTPException(status_code=404, detail="Generated MP4 output not found.")
    return FileResponse(path=str(output_file), media_type="video/mp4", filename=f"{safe_job_id}.mp4")


@app.post("/v1/jobs/{job_id}/control", dependencies=[Depends(verify_worker_auth)])
def control_job(job_id: str, req: JobControlRequest):
    safe_job_id = validate_safe_id(job_id, "job ID")
    job = get_redis_queue().fetch_job(safe_job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    owner_id = job.args[2] if len(job.args) > 2 else None
    if not owner_id or not secrets.compare_digest(str(owner_id), req.user_id):
        raise HTTPException(status_code=404, detail="Job not found")
    if req.action == "cancel":
        if job.get_status() not in {"queued", "deferred", "scheduled"}:
            raise HTTPException(
                status_code=409,
                detail="Only jobs that have not started can be canceled through this endpoint.",
            )
        job.cancel()
        return {"job_id": safe_job_id, "status": "canceled"}
    if req.action in {"pause", "resume"}:
        raise HTTPException(
            status_code=501,
            detail="Pause and resume are not supported by the current offline LivePortrait worker.",
        )
    raise HTTPException(status_code=400, detail="Unsupported job control action.")


@app.post("/v1/live/session", dependencies=[Depends(verify_worker_auth)])
def manage_live_session():
    raise HTTPException(
        status_code=501,
        detail="Live WebSocket streaming is not implemented by the official offline LivePortrait CLI integration.",
    )


@app.websocket("/ws/live/{session_id}/{project_id}")
async def live_stream_socket(websocket: WebSocket, session_id: str, project_id: str):
    await websocket.close(code=1003, reason="Live streaming is not implemented. Use offline animation jobs.")
