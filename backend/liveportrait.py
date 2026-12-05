import importlib.util
import os
from pathlib import Path


class LivePortraitEngine:
    """Readiness checker for the official LivePortrait offline inference CLI."""

    REQUIRED_MODEL_FILES = (
        "insightface/models/buffalo_l/2d106det.onnx",
        "insightface/models/buffalo_l/det_10g.onnx",
        "liveportrait/base_models/appearance_feature_extractor.pth",
        "liveportrait/base_models/motion_extractor.pth",
        "liveportrait/base_models/spade_generator.pth",
        "liveportrait/base_models/warping_module.pth",
        "liveportrait/landmark.onnx",
        "liveportrait/retargeting_models/stitching_retargeting_module.pth",
    )

    def __init__(self) -> None:
        self.source_dir = Path(os.getenv("LIVEPORTRAIT_SOURCE_DIR", "/opt/LivePortrait")).resolve()
        self.weights_dir = Path(os.getenv("LIVEPORTRAIT_WEIGHTS_DIR", str(self.source_dir / "pretrained_weights"))).resolve()
        self.device = os.getenv("LIVEPORTRAIT_DEVICE", "cuda").strip().lower()

    @property
    def weights_loaded(self) -> bool:
        # The CLI loads model files in its own inference process for each job.
        return all((self.weights_dir / item).is_file() for item in self.REQUIRED_MODEL_FILES)

    def health(self) -> dict:
        inference_script = self.source_dir / "inference.py"
        missing_models = [
            item for item in self.REQUIRED_MODEL_FILES
            if not (self.weights_dir / item).is_file()
        ]
        torch_available = importlib.util.find_spec("torch") is not None
        cuda_available = False
        gpu_name = None
        vram_total_gb = None
        torch_error = None

        if torch_available:
            try:
                import torch
                cuda_available = torch.cuda.is_available()
                if cuda_available:
                    properties = torch.cuda.get_device_properties(0)
                    gpu_name = properties.name
                    vram_total_gb = round(properties.total_memory / (1024 ** 3), 2)
            except Exception as exc:
                torch_error = str(exc)

        cli_available = inference_script.is_file()
        onnxruntime_available = importlib.util.find_spec("onnxruntime") is not None
        onnx_providers = []
        onnx_error = None
        if onnxruntime_available:
            try:
                import onnxruntime
                onnx_providers = onnxruntime.get_available_providers()
            except Exception as exc:
                onnx_error = str(exc)

        cpu_mode = self.device == "cpu"
        onnx_cpu_provider_available = "CPUExecutionProvider" in onnx_providers
        onnx_cuda_provider_available = "CUDAExecutionProvider" in onnx_providers
        compute_ready = (
            (cpu_mode and onnx_cpu_provider_available)
            or (not cpu_mode and cuda_available and onnx_cuda_provider_available)
        )
        runtime_ready = (
            cli_available
            and not missing_models
            and torch_available
            and onnxruntime_available
            and compute_ready
        )
        return {
            "status": "ok" if runtime_ready else "degraded",
            "engine": "LivePortrait",
            "ready": runtime_ready,
            "device": "cpu" if cpu_mode else "cuda",
            "cli_available": cli_available,
            "source_dir": str(self.source_dir),
            "weights_dir": str(self.weights_dir),
            "weights_loaded": not missing_models,
            "missing_model_files": missing_models,
            "torch_available": torch_available,
            "gpu_available": cuda_available,
            "gpu_name": gpu_name,
            "vram_total_gb": vram_total_gb,
            "torch_error": torch_error,
            "onnxruntime_available": onnxruntime_available,
            "onnx_cpu_provider_available": onnx_cpu_provider_available,
            "onnx_cuda_provider_available": onnx_cuda_provider_available,
            "onnx_providers": onnx_providers,
            "onnx_error": onnx_error,
            "live_streaming_supported": False,
            "supported_mode": "offline_image_to_video",
            "cpu_inference_note": "CPU mode is experimental in upstream LivePortrait and may be substantially slower than GPU inference." if cpu_mode else None,
        }
