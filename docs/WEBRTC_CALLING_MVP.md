# Fanme live camera and WebRTC calling MVP

## Implemented on this branch

- Browser camera and microphone capture using `getUserMedia`.
- A canvas-based outgoing video track using `HTMLCanvasElement.captureStream`.
- Five client-side image looks (natural, bright, vivid, monochrome, soft).
- One-to-one WebRTC offer/answer signaling stored in the configured Firestore database.
- ICE candidate exchange, shareable call URLs, microphone mute, camera disable, and call termination.
- Firestore rules restrict call and ICE-candidate access to authenticated, verified call participants. An unassigned invite can be fetched by a verified account so the invite recipient can claim it.

## Required deployment steps

1. Deploy the updated Firestore rules from the repository root:
   `firebase deploy --only firestore:rules`
   The repository's `firebase.json` selects the configured Firestore database. Confirm the Firebase CLI is authenticated to the intended project before deploying.
2. Rebuild/redeploy `fanme-web` after setting the public TURN configuration below.
3. Add the deployed Fanme domain to Firebase Authentication's authorized domains.
4. Test two separate signed-in accounts on different networks and devices.

## TURN relay configuration

The client includes Google's public STUN server for basic connectivity. STUN alone does not provide reliable connectivity through symmetric NATs, restrictive corporate networks, or some mobile carriers. For production calls, provision a TURN service and configure these Render environment variables on `fanme-web`:

- `NEXT_PUBLIC_TURN_URL`: comma-separated TURN URLs, for example `turn:turn.example.com:3478?transport=udp,turns:turn.example.com:5349?transport=tcp`.
- `NEXT_PUBLIC_TURN_USERNAME`: short-lived TURN username or provider-issued username.
- `NEXT_PUBLIC_TURN_CREDENTIAL`: corresponding TURN credential.

These values are exposed to the browser bundle by the `NEXT_PUBLIC_` prefix. Do not put a long-lived TURN secret in a public client bundle. Use a TURN provider with time-limited credentials or add an authenticated credential-minting endpoint before production.

## Current limits — not yet implemented

- AI face identity transformation / LivePortrait frame-by-frame inference. The existing LivePortrait worker is an offline job processor and is not called by the WebRTC path.
- Advanced landmark-aware face effects, segmentation, background replacement, beauty retouching, or GPU acceleration.
- Group calls, ringing/push notifications, call history, presence, moderation, and reconnect recovery.
- Production TURN credential minting and network-quality adaptation.
- Desktop virtual camera drivers for Windows/macOS.
- Native iOS and Android applications.
- Direct replacement of the built-in camera inside WhatsApp, Facebook Messenger, or Telegram mobile calls. These apps do not expose a general third-party camera replacement API. Fanme call links can be shared through those apps; desktop virtual-camera compatibility requires a separate signed driver and app-specific testing.

## Security and privacy notes

- Camera and microphone permissions are requested only after the user starts or joins a call.
- Calls are peer-to-peer WebRTC media; the signaling database stores SDP and ICE metadata, not recorded media.
- No call recording is implemented.
- Firestore call documents and candidate subcollections are participant-scoped by rules. Deploy the rules before enabling the feature for real users.
- Review TURN provider logging/retention and use expiring credentials before production launch.

## Acceptance test

1. Sign in with two different verified Fanme accounts in two browser profiles/devices.
2. On device A, open Live Studio, enable camera, and create an invitation.
3. Share the generated invitation URL to device B; sign in and join.
4. Confirm both local and remote video/audio, change the camera look during the call, mute/unmute, disable/re-enable the camera, and end the call from either side.
5. Repeat across different networks with TURN configured. STUN-only success on one network is not a production connectivity guarantee.
