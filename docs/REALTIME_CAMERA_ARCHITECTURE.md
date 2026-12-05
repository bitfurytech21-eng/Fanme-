# Fanme cross-platform live camera and calling architecture

## Product requirement

Fanme must support iOS, Android, Windows, and macOS. Users should be able to capture camera and microphone media in Fanme, apply supported real-time effects, and use that processed feed in a Fanme live call. Where the operating system and target application permit it, desktop users may expose the Fanme output as a virtual webcam/microphone to third-party calling applications.

Do not advertise Fanme as a selectable camera inside WhatsApp, Facebook Messenger, or Telegram on iOS/Android. Those apps do not provide a general third-party virtual-camera extension point on mobile operating systems.

## Platform delivery

### iOS
- Build a native iOS camera/call client using AVFoundation and WebRTC-compatible capture/rendering.
- Request camera and microphone permissions with clear in-app explanations.
- Keep processing and capture inside Fanme; share call invitations to WhatsApp, Messenger, and Telegram using the platform share sheet.
- Do not claim that Fanme can replace the camera inside those apps' native calls.

### Android
- Build a native Android camera/call client using CameraX (or Camera2 where needed) and WebRTC-compatible media tracks.
- Request camera and microphone permissions at runtime.
- Support Fanme-hosted calls and shareable invitation links.
- Do not claim that Fanme can replace the camera inside third-party native calls.

### Windows
- Build the Fanme desktop camera pipeline and a signed virtual-camera component using supported Windows Media Foundation / virtual camera APIs.
- Publish the processed output as a virtual camera only after installer, signing, privacy, and compatibility testing.
- Third-party apps must independently support selecting external/virtual cameras.

### macOS
- Build the Fanme desktop camera pipeline and a signed Core Media I/O camera extension (system extension) for virtual-camera output.
- Require user approval for the camera extension and follow Apple's signing/notarization requirements.
- Third-party apps must independently support selecting external/virtual cameras.

## Real-time media architecture

1. Capture local camera and microphone with explicit permission.
2. Run a low-latency effect pipeline on-device where feasible. Do not route live frames through the Render CPU inference queue.
3. Publish audio/video tracks into Fanme calls using WebRTC with a signaling service and STUN/TURN configuration.
4. For desktop virtual-camera support, publish the same processed video frames to the OS virtual-camera output.
5. Provide a safe unprocessed-camera fallback when effects are unavailable or exceed the device's performance budget.
6. Display clear camera/microphone state, mute controls, camera switching, connection quality, and an immediate stop-camera control.

## Important separation from existing LivePortrait backend

The existing LivePortrait backend is an offline image-plus-driving-video job service. It is not a real-time, frame-by-frame video-call processor. Its queued CPU inference on Render must not be represented as a live-call effect engine. A separate optimized on-device or GPU real-time model/runtime must be selected, licensed, integrated, and benchmarked before real-time portrait animation can be promised.

## Security and privacy requirements

- Obtain explicit camera and microphone permission and show a persistent in-call camera indicator.
- Use encrypted WebRTC transport and authenticated signaling.
- Never record or persist call media by default.
- If recording is added later, require explicit participant consent and visible recording state.
- Do not scrape, intercept, inject into, or reverse-engineer WhatsApp, Messenger, or Telegram calls.
- Validate uploaded/imported media separately from live camera permissions.

## Acceptance criteria

- iOS and Android users can preview their camera, apply supported real-time effects, join a Fanme call, switch cameras, mute/unmute, and end the call.
- Windows and macOS users can do the same in Fanme desktop.
- Desktop virtual-camera installers are signed, permissioned, uninstallable, and verified in a compatibility matrix for WhatsApp Desktop, Messenger surfaces, Telegram Desktop, and common conferencing apps.
- Mobile documentation clearly explains that third-party native calls cannot generally select Fanme as their camera source.
- Calls remain usable with effects disabled and with weak network conditions.
- No release is marked production-ready until device tests, WebRTC security review, and real-world latency tests pass.
