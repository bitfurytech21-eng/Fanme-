# Fanme LivePortrait deployment on Render (CPU)

This is an experimental CPU-only deployment. Render runs this service without an NVIDIA GPU. Upstream LivePortrait describes its `flag_force_cpu` option as work in progress, so CPU inference must be validated with a real test portrait and driving video before production use. Expect substantially slower generation than a suitable GPU.

## Architecture

The Render web service runs the FastAPI API and RQ worker in one container so uploaded inputs, generated outputs, and the worker share the same persistent disk. Redis is external (for example, Upstash). This single-service layout is intentional: the current queue passes local filesystem paths to the worker, so splitting API and worker into separate Render services would require shared object storage or a redesigned job payload.

## Deploy with the Blueprint

1. Push the repository to GitHub.
2. In Render, choose **New + → Blueprint** and connect `bitfurytech21-eng/Fanme-`.
3. Select the `main` branch and let Render read the root `render.yaml`.
4. Choose a paid instance plan with enough memory for CPU inference. Start with at least 4 GB RAM; 8 GB or more is preferable if available. Check Render's current plan pricing before creating the service.
5. Create a Redis database with TLS support (for example, Upstash) and copy its private Redis URL. Do not put credentials in Git.
6. When prompted for Blueprint environment values, enter `REDIS_URL` and a long random `PERSONALIVE_API_KEY`. Keep the API key private.
7. Create the service. It builds from `backend/Dockerfile.render`, exposes port 8000, and mounts a persistent disk at `/workspace`.

## Install model weights

The persistent disk starts empty. After the first successful deploy, open the service's Shell in Render and run:

```bash
git lfs install
git clone https://huggingface.co/KwaiVGI/LivePortrait /workspace/pretrained_weights
```

If the directory already exists, do not clone over it. Check that the following files exist:

- `/workspace/pretrained_weights/insightface/models/buffalo_l/2d106det.onnx`
- `/workspace/pretrained_weights/liveportrait/base_models/appearance_feature_extractor.pth`
- `/workspace/pretrained_weights/liveportrait/base_models/motion_extractor.pth`
- `/workspace/pretrained_weights/liveportrait/base_models/spade_generator.pth`
- `/workspace/pretrained_weights/liveportrait/base_models/warping_module.pth`
- `/workspace/pretrained_weights/liveportrait/landmark.onnx`
- `/workspace/pretrained_weights/liveportrait/retargeting_models/stitching_retargeting_module.pth`

Restart the service after the weights finish downloading.

## Connect the Fanme web application

In the environment settings of the Fanme Next.js hosting service, set:

- `PERSONALIVE_API_URL` to the Render service's HTTPS URL (no trailing slash)
- `PERSONALIVE_API_KEY` to the exact same secret configured as `PERSONALIVE_API_KEY` on Render

Redeploy the Fanme web application after saving the variables.

## Verify before production

Open `https://YOUR-RENDER-SERVICE.onrender.com/health`. Confirm:

- `ready: true`
- `device: "cpu"`
- `onnx_cpu_provider_available: true`
- `missing_model_files: []`

Then submit a short test portrait and driving video through Fanme. Confirm that a non-empty MP4 is generated and saved to the user's private media storage. If the upstream CPU path fails or is too slow for acceptable use, do not advertise CPU inference as production-ready; use a GPU host for this service.

## Current feature limitations

- This deployment supports the current offline human portrait image-to-video job path only. The configured CPU flag is explicitly marked work-in-progress by the upstream project; do not consider this a production-quality inference engine until the image build and a real end-to-end MP4 test both pass.
- Reference fusion and live WebSocket streaming remain unimplemented (HTTP 501).
- Requested fps, resolution, and motion_scale are currently recorded as metadata; the existing CLI adapter does not apply them as output transformations.
- Animal animation is not included.
