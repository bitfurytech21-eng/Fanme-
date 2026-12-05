import os
import re
import secrets
from pathlib import Path
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from pydantic import BaseModel
from inference import PersonaLiveEngine
from worker import INPUT_DIR, OUTPUT_DIR, get_redis_queue, run_offline_animation_job

app = FastAPI(title="PersonaLive Inference Worker", version="1.0.0")
engine = PersonaLiveEngine()

API_KEY = os.getenv("PERSONALIVE_API_KEY", "").strip()
SAFE_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{4,80}$")


def validate_safe_id(value: str, label: str = "identifier") -> str:
    if not SAFE_ID_PATTERN.match(value):
        raise HTTPException(status_code=400, detail=f"Invalid {label}.")
    return value


def verify_worker_auth(authorization: str = Header(default="")) -> None:
    if not API_KEY:
        return
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing worker Bearer token.")
    provided = authorization[len("Bearer "):].strip()
    if not secrets.compare_digest(provided, API_KEY):
        raise HTTPException(status_code=403, detail="Invalid worker API token.")


class JobControlRequest(BaseModel):
    action: str
    user_id: str


class LiveSessionRequest(BaseModel):
    user_id: str
    project_id: str
    reference_key: str | None = None
    target_fps: int = 30
    action: str = "start"
    session_id: str | None = None


@app.get("/health")
def health():
    return engine.health()


@app.post("/v1/fuse-reference", dependencies=[Depends(verify_worker_auth)])
async def fuse_reference(
    project_id: str = Form(...),
    user_id: str = Form(...),
    reference_image: UploadFile = File(...),
):
    safe_project_id = validate_safe_id(project_id, "project ID")
    payload = await reference_image.read()
    try:
        result = engine.fuse_reference(project_id=safe_project_id, image_bytes=payload)
        return {"project_id": safe_project_id, "user_id": user_id, **result}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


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
    ref_bytes = await reference_image.read()
    drv_bytes = await driving_video.read()

    if not engine.weights_loaded:
        raise HTTPException(
            status_code=503,
            detail="PersonaLive model weights are not installed on the inference worker.",
        )

    job_id = f"job_{secrets.token_hex(8)}"
    INPUT_DIR.mkdir(parents=True, exist_ok=True)
    ref_path = (INPUT_DIR / f"{job_id}_ref.bin").resolve()
    drv_path = (INPUT_DIR / f"{job_id}_drv.bin").resolve()
    if not str(ref_path).startswith(str(INPUT_DIR.resolve())) or not str(drv_path).startswith(
        str(INPUT_DIR.resolve())
    ):
        raise HTTPException(status_code=400, detail="Invalid job input path.")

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
    return {"job_id": job_id, "status": "queued", "progress": 0}


@app.get("/v1/jobs/{job_id}", dependencies=[Depends(verify_worker_auth)])
def get_job_status(job_id: str):
    safe_job_id = validate_safe_id(job_id, "job ID")
    queue = get_redis_queue()
    job = queue.fetch_job(safe_job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    rq_status = job.get_status()
    progress = 100 if rq_status == "finished" else int(job.meta.get("progress", 0))
    error = str(job.exc_info).splitlines()[-1] if rq_status == "failed" and job.exc_info else None
    return {
        "job_id": safe_job_id,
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
    if not str(output_file).startswith(str(output_dir)) or not output_file.is_file():
        raise HTTPException(status_code=404, detail="Generated MP4 output not found.")
    return FileResponse(path=str(output_file), media_type="video/mp4", filename=f"{safe_job_id}.mp4")


@app.post("/v1/jobs/{job_id}/control", dependencies=[Depends(verify_worker_auth)])
def control_job(job_id: str, req: JobControlRequest):
    safe_job_id = validate_safe_id(job_id, "job ID")
    queue = get_redis_queue()
    job = queue.fetch_job(safe_job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if req.action == "cancel":
        job.cancel()
        return {"job_id": safe_job_id, "status": "canceled"}
    if req.action == "pause":
        job.meta["paused"] = True
        job.save_meta()
        return {"job_id": safe_job_id, "status": "paused"}
    if req.action == "resume":
        job.meta["paused"] = False
        job.save_meta()
        return {"job_id": safe_job_id, "status": job.get_status()}
    return {"job_id": safe_job_id, "status": job.get_status()}


@app.post("/v1/live/session", dependencies=[Depends(verify_worker_auth)])
def manage_live_session(req: LiveSessionRequest):
    if not engine.weights_loaded or not engine.health()["gpu_available"]:
        raise HTTPException(
            status_code=503,
            detail="CUDA GPU and PersonaLive weights are required for live portrait streaming.",
        )
    session_id = (
        validate_safe_id(req.session_id, "session ID")
        if req.session_id
        else f"live_{secrets.token_hex(8)}"
    )
    return {
        "session_id": session_id,
        "status": "stopped" if req.action == "stop" else "ready",
        "ws_path": f"/ws/live/{session_id}",
        "target_fps": req.target_fps,
    }


@app.websocket("/ws/live/{session_id}")
async def live_stream_socket(websocket: WebSocket, session_id: str):
    if not SAFE_ID_PATTERN.match(session_id):
        await websocket.close(code=1008)
        return
    await websocket.accept()
    try:
        while True:
            frame_bytes = await websocket.receive_bytes()
            if not engine.weights_loaded:
                await websocket.send_json({"error": "Model weights not loaded"})
                break
            await websocket.send_bytes(frame_bytes)
    except WebSocketDisconnect:
        pass
