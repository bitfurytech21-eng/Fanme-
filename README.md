# Fanme

Fanme is a Next.js application with a Python FastAPI/RQ service for offline LivePortrait image-to-video inference.

## Render deployment

The repository includes a Render Blueprint at [render.yaml](./render.yaml). It provisions:

- `fanme-web`: the Next.js standalone web application
- `fanme-liveportrait`: FastAPI and RQ worker in one CPU-only container
- `fanme-redis`: private Render Key Value datastore
- Persistent disks for user media and LivePortrait model weights
- A generated shared inference API key attached to both app and worker

### Deploy

1. Open https://dashboard.render.com/blueprints.
2. Create a Blueprint from `bitfurytech21-eng/Fanme-`, branch `main`.
3. Review the plans and persistent-disk sizes in `render.yaml` before approving.
4. Supply the actual HTTPS URLs for `APP_URL` and `PERSONALIVE_API_URL` when prompted. Correct them in the `fanme-web` Environment page if Render assigns different hostnames.
5. After the first inference-service deploy, download model weights to its persistent disk as described in [backend/DEPLOYMENT.md](./backend/DEPLOYMENT.md).
6. Add the deployed web hostname to Firebase Authentication's Authorized domains and deploy the Firestore rules using the included `firebase.json` and `.firebaserc`.

## CPU inference warning

This Render-only configuration has no NVIDIA GPU. The upstream LivePortrait `--flag_force_cpu` option is marked work in progress. Inference may be slow or unstable; validate with a real portrait and driving video before production use.

## Local backend tests

```bash
cd backend
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
```

## Current inference scope

- Offline human portrait image-to-video jobs
- Reference fusion and live WebSocket streaming are not implemented
- Requested fps, resolution, and motion_scale are currently metadata only
- Animal animation is not included

See [backend/DEPLOYMENT.md](./backend/DEPLOYMENT.md) for detailed setup and verification steps.
