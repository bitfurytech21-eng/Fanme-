# Fanme Render deployment

This Blueprint deploys the **Fanme Next.js application**, the **LivePortrait inference API/worker**, a **private Render Key Value Redis instance**, and persistent media/model storage on Render.

## Important CPU limitation

This configuration is Render-only and does not use an NVIDIA GPU. It selects the upstream LivePortrait `--flag_force_cpu` option, which the upstream project marks as work in progress. CPU inference can be substantially slower than GPU inference and is not production-validated until a real portrait plus driving-video test produces a non-empty MP4. Do not promise production throughput before that test passes.

## Resources created by render.yaml

| Resource | Render plan | Purpose |
|---|---|---|
| `fanme-web` | `1c-2g` | Main Next.js application |
| `fanme-liveportrait` | `2c-8g` | FastAPI and RQ worker in one CPU container |
| `fanme-redis` | `1g` | Private persistent job queue |
| Fanme media disk | 20 GB | User uploads and generated media |
| LivePortrait disk | 50 GB | Pretrained model weights and inference files |

All services use the Oregon region so the app, worker, and Redis can communicate over Render's private network. The web and inference services each use a persistent disk and therefore run as a single instance.

## Deploy the Blueprint

1. Push the repository to GitHub.
2. Open the Render Blueprint dashboard: https://dashboard.render.com/blueprints
3. Choose **New Blueprint Instance** and connect `bitfurytech21-eng/Fanme-`.
4. Select the `main` branch and let Render read the root `render.yaml`.
5. Review the three services, two disks, and current plan prices before approving. Render charges for paid compute, Key Value, and persistent storage.
6. The Blueprint generates one strong `PERSONALIVE_API_KEY` in a shared Render environment group and attaches it to both the Next.js app and inference service. Do not copy it into GitHub.
7. When Render prompts for `APP_URL` and `PERSONALIVE_API_URL`, enter the HTTPS URLs shown for the two services. They will commonly resemble:
   - `https://fanme-web.onrender.com`
   - `https://fanme-liveportrait.onrender.com`
   If Render assigns different hostnames, correct these two values in the `fanme-web` service's Environment page after creation.
8. Approve the Blueprint. Render builds and deploys the web app, inference service, and Redis datastore.
9. In Firebase Authentication settings for the configured Firebase project, add the actual `fanme-web` Render hostname to **Authorized domains**. Also confirm the Google sign-in provider is enabled and its OAuth configuration allows the deployed domain.
10. Deploy the repository's Firestore rules to the configured Firebase project/database after reviewing them: install Firebase CLI, authenticate with an account that has access to the project, then run `firebase deploy --only firestore:rules` from the repository root. The repo now includes `firebase.json` and `.firebaserc` for this configured Firestore database.

The web service uses Node 22 (from `.node-version`) and Next.js standalone output. Its Render build command installs npm dependencies, builds the app, and copies static assets into the standalone directory. The start command runs `node .next/standalone/server.js`.

## Install pretrained model weights

The first deployment leaves the model disk empty. Once `fanme-liveportrait` is running, open its Shell in Render and run:

```bash
git lfs install
git clone https://huggingface.co/KwaiVGI/LivePortrait /workspace/pretrained_weights
```

Do not run the clone command again if the folder already exists. The persistent disk keeps the weights across service restarts and deployments.

Confirm these model files exist:

- `/workspace/pretrained_weights/insightface/models/buffalo_l/2d106det.onnx`
- `/workspace/pretrained_weights/insightface/models/buffalo_l/det_10g.onnx`
- `/workspace/pretrained_weights/liveportrait/base_models/appearance_feature_extractor.pth`
- `/workspace/pretrained_weights/liveportrait/base_models/motion_extractor.pth`
- `/workspace/pretrained_weights/liveportrait/base_models/spade_generator.pth`
- `/workspace/pretrained_weights/liveportrait/base_models/warping_module.pth`
- `/workspace/pretrained_weights/liveportrait/landmark.onnx`
- `/workspace/pretrained_weights/liveportrait/retargeting_models/stitching_retargeting_module.pth`

Restart `fanme-liveportrait` after the weights finish downloading.

## Persistent user media

The Next.js service stores private user media at:

```text
/var/data/personaflow-media
```

This directory is on the `fanme-web` persistent disk. Do not change `MEDIA_STORAGE_DIR` to `/tmp` in production: Render's ordinary filesystem is ephemeral, and user files would be lost during a redeploy or restart.

Because local media storage is attached to one Render service instance, do not scale `fanme-web` to multiple instances without migrating media to shared object storage.

## Verify deployment

1. Open the Fanme website URL from the Render dashboard.
2. Open `https://YOUR-LIVEPORTRAIT-SERVICE.onrender.com/health`.
3. Confirm the inference response reports:
   - `ready: true`
   - `device: "cpu"`
   - `onnx_cpu_provider_available: true`
   - `missing_model_files: []`
4. Sign in to Fanme with a verified user account.
5. Submit a short test portrait and driving video.
6. Confirm the RQ job completes, a non-empty MP4 is created, and the Next.js API saves it to the user's private media directory.

The health endpoint returning HTTP 200 only confirms that the API process is responding; it does not by itself prove that model weights are installed or inference works. The real MP4 test is mandatory.

## CI and automatic deployments

- `.github/workflows/backend-tests.yml` compiles the Python backend and runs backend unit tests.
- `.github/workflows/render-cpu-build.yml` builds the Render CPU Docker image and validates the Blueprint structure.
- `.github/workflows/frontend-build.yml` installs Node dependencies and runs the Next.js production build.
- The Render services use `autoDeployTrigger: checksPass`, so Render waits for repository checks before automatically deploying a commit.

## Current feature limitations

- This stage supports offline human portrait image-to-video jobs only.
- CPU inference is upstream work-in-progress and may be too slow or unstable for production.
- Persistent reference fusion and live WebSocket streaming are not implemented; those endpoints return HTTP 501.
- Requested fps, resolution, and motion_scale are recorded as job metadata; the current CLI adapter does not apply them as output transformations.
- Animal animation is not included.
