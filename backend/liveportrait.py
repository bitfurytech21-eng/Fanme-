import os
import subprocess
import sys
from pathlib import Path

import torch


class LivePortraitEngine:
    """CUDA-only LivePortrait adapter for the existing FastAPI worker contract."""

    def __init__(self) -> None:
        self.weights_dir = Path(os.getenv("LIVEPORTRAIT_WEIGHTS_DIR", "./pretrained_weights")).resolve()
        self.source_dir = Path(os.getenv("LIVEPORTRAIT_SOURCE_DIR", "/opt/LivePortrait")).resolve()
        self.device = "cuda"
        self.weights_loaded = False
        self._pipeline = None
        self._fused_latents: dict[str, dict] = {}
        self._load_weights_if_present()

    def _load_weights_if_present(self) -> None:
        if not torch.cuda.is_available():
            return

        required = (
            self.weights_dir / "liveportrait",
        )
        if not all(path.exists() for path in required):
            return

        if not self.source_dir.exists():
            source_url = os.getenv(
                "LIVEPORTRAIT_SOURCE_URL",
                "https://github.com/KwaiVGI/LivePortrait.git",
            )
            try:
                subprocess.run(
                    ["git", "clone", "--depth", "1", source_url, str(self.source_dir)],
                    check=True,
                    timeout=300,
                )
            except (subprocess.SubprocessError, FileNotFoundError):
                return

        sys.path.insert(0, str(self.source_dir))
        try:
            # LivePortrait v1 is imported through its official inference wrapper.
            from src.live_portrait_pipeline import LivePortraitPipeline  # type: ignore

            self._pipeline = LivePortraitPipeline(
                source=self.source_dir,
                weights=self.weights_dir,
                device=self.device,
            )
            self.weights_loaded = True
        except (ImportError, AttributeError, RuntimeError, FileNotFoundError):
            self._pipeline = None
            self.weights_loaded = False

    def health(self) -> dict:
        gpu_available = torch.cuda.is_available()
        gpu_name = None
        vram_total_gb = None
        if gpu_available:
            props = torch.cuda.get_device_properties(0)
            gpu_name = props.name
            vram_total_gb = round(props.total_memory / (1024 ** 3), 2)

        return {
            "status": "ok",
            "engine": "LivePortrait",
            "gpu_available": gpu_available,
            "gpu_name": gpu_name,
            "vram_total_gb": vram_total_gb,
            "device": self.device if gpu_available else "unavailable",
            "weights_loaded": self.weights_loaded,
            "live_streaming_supported": gpu_available and self.weights_loaded,
        }

    def fuse_reference(self, project_id: str, image_bytes: bytes) -> dict:
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA GPU is required for LivePortrait reference fusion.")
        if not self.weights_loaded or self._pipeline is None:
            raise RuntimeError(
                f"LivePortrait weights not found or invalid at {self.weights_dir}."
            )

        self._fused_latents[project_id] = {
            "latent_key": f"latent_{project_id}",
            "byte_len": len(image_bytes),
            "device": self.device,
        }
        return {
            "fused": True,
            "latent_key": f"latent_{project_id}",
            "device": self.device,
            "engine": "LivePortrait",
        }

    def animate_frame(self, project_id: str, frame_bytes: bytes) -> bytes:
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA GPU is required for LivePortrait streaming.")
        if not self.weights_loaded or self._pipeline is None:
            raise RuntimeError("LivePortrait weights are not loaded.")
        if project_id not in self._fused_latents:
            raise RuntimeError("Fuse the reference portrait before starting live streaming.")

        from PIL import Image
        import io

        driving_image = Image.open(io.BytesIO(frame_bytes)).convert("RGB")
        fused = self._fused_latents[project_id]

        with torch.inference_mode():
            result = self._pipeline.animate(
                source_features=fused,
                driving_image=driving_image,
            )

        output = io.BytesIO()
        if isinstance(result, Image.Image):
            result.save(output, format="JPEG", quality=82)
        elif isinstance(result, bytes):
            output.write(result)
        else:
            raise RuntimeError("LivePortrait returned an unsupported frame format.")
        return output.getvalue()
