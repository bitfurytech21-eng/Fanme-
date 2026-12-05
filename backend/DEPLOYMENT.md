# Fanme LivePortrait CUDA deployment

Fanme's first production inference stage runs the official **human** LivePortrait image-to-video pipeline. It needs an NVIDIA GPU with a compatible NVIDIA container runtime, persistent storage for model weights and generated media, and a Redis service.

## Recommended RunPod layout

Use **one RunPod GPU Pod** for the API and RQ worker. The container starts both processes, so they share the same filesystem and GPU. Use a managed/external Redis service (for example, an Upstash Redis database) and keep its connection URL private.

### 1. Prepare the model weights

Create a persistent RunPod volume and mount it at `/workspace`. The model weights must be stored at `/workspace/pretrained_weights`.

From a terminal with Git LFS installed, download the official weights:

```bash
git lfs install
git clone https://huggingface.co/KwaiVGI/LivePortrait /workspace/pretrained_weights
```

The mounted folder must contain the `insightface/` and `liveportrait/` directories expected by the official LivePortrait model layout. Keep this volume attached when the Pod is stopped or recreated.

### 2. Build and publish the container

Build the image from the `backend/` directory:

```bash
docker build -t fanme-liveportrait-worker .
```

Publish it to a container registry your RunPod Pod can access, then select that image when creating the Pod. The image uses CUDA 12.1 / cuDNN 8 and PyTorch 2.3.0 CUDA 12.1 wheels. The official LivePortrait source is cloned during image build; weights are deliberately kept outside the image.

### 3. Create the RunPod GPU Pod

In RunPod, create a GPU Pod with:

- A CUDA-compatible NVIDIA GPU; start with an NVIDIA L4 or RTX 4090 class GPU if available in your region and budget
- Your published Fanme container image
- Persistent volume mounted at `/workspace`
- HTTP port `8000` exposed
- Container startup command left as the image default (`/app/start.sh`)

Set these environment variables in the Pod configuration:

| Variable | Value |
|---|---|
| `REDIS_URL` | Your private Redis connection URL |
| `PERSONALIVE_API_KEY` | A long random secret shared with the Fanme web app |
| `LIVEPORTRAIT_WEIGHTS_DIR` | `/workspace/pretrained_weights` |
| `LIVEPORTRAIT_INPUT_DIR` | `/workspace/data/inputs` |
| `LIVEPORTRAIT_OUTPUT_DIR` | `/workspace/data/outputs` |

Do not put secrets in GitHub source files or send them in chat. Configure them as encrypted environment variables in the hosting dashboards.

### 4. Connect Fanme to the GPU worker

In the environment settings of the Fanme Next.js hosting service, set:

- `PERSONALIVE_API_URL` to the public HTTPS URL RunPod assigns to port 8000
- `PERSONALIVE_API_KEY` to exactly the same secret used by the GPU Pod

Redeploy the web app after setting these values. The Next.js server proxies authenticated user requests to the private-key-protected worker.

### 5. Verify GPU readiness

Open the RunPod HTTPS endpoint followed by `/health`. Do not send user jobs until the response reports:

- `ready: true`
- `gpu_available: true`
- `onnx_cuda_provider_available: true`
- `missing_model_files: []`

Also check the Pod logs for both the API server and RQ worker starting without errors. Then submit a test portrait and driving video through Fanme and confirm that a non-empty MP4 is generated and returned to the user's private media storage.

## Local Docker alternative

For a local NVIDIA machine with NVIDIA Container Toolkit installed, build with `docker build -t fanme-liveportrait-worker .` and run with `docker run --gpus all -p 8000:8000 -e REDIS_URL=... -e PERSONALIVE_API_KEY=... -v /srv/fanme:/workspace fanme-liveportrait-worker`.

## Scope and limitations

- Supported in this stage: offline human image-to-video portrait animation.
- Reference-fusion and live WebSocket endpoints deliberately return HTTP 501; they are not implemented by the official offline CLI adapter.
- The API accepts `fps`, `resolution`, and `motion_scale` as metadata, but the current CLI adapter does not apply them as output transformations.
- Animal animation, real-time streaming, facial-control sliders, and video-to-video editing are not part of this stage.

Official upstream source and setup: https://github.com/KwaiVGI/LivePortrait
