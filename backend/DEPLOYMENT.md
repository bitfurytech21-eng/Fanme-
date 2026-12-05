# LivePortrait CUDA worker deployment

This backend runs the official **human** LivePortrait inference CLI. It requires an NVIDIA GPU, a working NVIDIA container runtime, Redis, and the official pretrained model files. A CPU-only web host will not pass the worker readiness check.

## 1. Prepare the model files

The Docker image clones the official source into `/opt/LivePortrait` and installs its Python dependencies. Model weights are not baked into the image.

On a machine with Git LFS installed, download the official weights into a directory on persistent storage:

```bash
git lfs install
git clone https://huggingface.co/KwaiVGI/LivePortrait /srv/fanme/pretrained_weights
```

The mounted directory must contain the `insightface/` and `liveportrait/` folders shown in the official LivePortrait README.

## 2. Build the image

Run this from the `backend/` directory:

```bash
docker build -t fanme-liveportrait-worker .
```

The image uses the CUDA 12.1 / cuDNN 8 runtime and the PyTorch 2.3.0 CUDA 12.1 wheels. The official LivePortrait requirements are installed during the image build.

## 3. Run the API and RQ worker

Both containers must use the same Redis service, the same model directory, and the same shared input/output directory. Replace the example Redis URL and API key with real values. Do not leave `PERSONALIVE_API_KEY` empty on a network-accessible deployment.

Start the API:

```bash
docker run -d --name fanme-inference-api --gpus all -p 8000:8000 \
  -e REDIS_URL="redis://YOUR_REDIS_HOST:6379/0" \
  -e PERSONALIVE_API_KEY="YOUR_LONG_RANDOM_SECRET" \
  -e LIVEPORTRAIT_INPUT_DIR="/data/inputs" \
  -e LIVEPORTRAIT_OUTPUT_DIR="/data/outputs" \
  -v /srv/fanme/pretrained_weights:/opt/LivePortrait/pretrained_weights:ro \
  -v fanme-inference-data:/data \
  fanme-liveportrait-worker
```

Start the queue worker using the same settings and volumes:

```bash
docker run -d --name fanme-inference-queue --gpus all \
  -e REDIS_URL="redis://YOUR_REDIS_HOST:6379/0" \
  -e PERSONALIVE_API_KEY="YOUR_LONG_RANDOM_SECRET" \
  -e LIVEPORTRAIT_INPUT_DIR="/data/inputs" \
  -e LIVEPORTRAIT_OUTPUT_DIR="/data/outputs" \
  -v /srv/fanme/pretrained_weights:/opt/LivePortrait/pretrained_weights:ro \
  -v fanme-inference-data:/data \
  --entrypoint python3 fanme-liveportrait-worker worker.py
```

The API and queue worker must share the same persistent `/data` volume: the API saves uploads there and the worker reads them; the API then serves completed MP4 files from that same volume.

## 4. Verify readiness

Open `https://YOUR_WORKER_HOST/health`. The response must include:

- `"ready": true`
- `"gpu_available": true`
- `"onnx_cuda_provider_available": true`
- `"missing_model_files": []`

If readiness is false, use the reported missing model files, CUDA status, or ONNX Runtime status to diagnose the deployment before sending user jobs.

## Scope and limitations

- This deployment currently supports offline human image-to-video portrait animation.
- The reference-fusion and live WebSocket endpoints deliberately return HTTP 501; they are not implemented by the official CLI adapter.
- The API accepts reference images and driving videos, but requested `fps`, `resolution`, and `motion_scale` are retained as metadata and are not applied as CLI transformations yet.
- Animal animation, real-time streaming, facial-control sliders, and video-to-video editing are not part of this stage.

Official setup and model-file layout: https://github.com/KwaiVGI/LivePortrait
