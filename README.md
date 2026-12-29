# Yellow Room — Motion Lab (prototype 0.3.4)

An original first-person camera-controlled physics sandbox for developing a future horror game. The first milestone is deliberately a bright, yellow, empty test room with movable objects, no enemies or horror events.

## Deploy on GitHub Pages

Upload **the contents of this folder** to the repository root (including index.html, style.css, game.js, tracking-core.js, hand-worker.js, .nojekyll). On GitHub, open Settings > Pages, select Deploy from a branch, select main and /(root), then Save. Open the HTTPS Pages URL.

## Run locally

Serve the files using a static web server, for example `python -m http.server 8000` and visit `http://localhost:8000`. Camera access requires HTTPS or localhost; opening index.html directly may fail.

Internet access is required to load the pinned Three.js, cannon-es, and MediaPipe Vision Tasks / Hands / Face Detection dependencies. The optional worker model is downloaded from Google's public MediaPipe model storage; frames never leave your browser. No API keys or backend are needed.

## Controls

Camera: select Start with camera, allow the browser's camera permission, face forward, and click Calibrate with either hand or your face in view. You can calibrate each tracker independently. To re-align left/right arms, hold both hands apart on their own sides and select Calibrate (without holding an object). Shoulders and full-body visibility are not needed. Camera frames stay in browser memory and are not uploaded or recorded by this app. Move gently while seated with clear space.

- Move a hand to position the corresponding virtual hand. Depth is estimated from hand apparent size and pose.
- Make a fist or pinch near a movable object to grab; open your hand to release.
- Make a small movement before releasing to toss objects.
- Gently bring both open palms together to test clapping. The counter reports recognized claps; very brief occlusion can be estimated from a recent converging pair.
- Open-hand backward or downward strokes move forward. By default, move both open hands together to steer the actual heading left/right or look up/down. A large, deliberate one-hand movement also works; neutral stops turning. Head steering is optional and requires restarting the camera after enabling. Either hand works without face visibility.
- WASD or arrow keys move; Q/E turn; Space jumps. Drag the view to look. F grabs/releases with the right hand in non-camera mode; on touch use directional buttons and GRAB.
- Reset room restores all physics bodies. Help contains optional gesture and head movement toggles and hand sensitivity.

## Limitations / next test

A normal monocular webcam cannot measure precise 3D hand position. This version estimates depth using apparent palm size corrected by the AI’s 3D hand landmarks when available, independently tracks hands with screen-side calibration, learned hand-label convention and continuity, plus a separate optional face detector, uses an optional background MediaPipe HandLandmarker with auto-benchmarked GPU/CPU delegate, pre-game warm-up and slow-device compatibility fallback, applies short bounded motion prediction and faster adaptive smoothing, recovers briefly missing hands, and uses an adjustable reach mapping. Both virtual arms stay rendered; brief detection gaps blend from the last pose and longer gaps return the arms to rest, with no inferred grab or movement. A sustained tracking loss safely releases held objects. The viewport limits the avatar wrists so they stay visible. The preview reports detection rate, model latency, and visible tracker count. A 60 Hz camera is requested when available, but actual input and inference rate depend on the device. A single webcam cannot guarantee detection during full occlusion; inferred claps are labeled, and the worker path is not supported on every browser. The camera, comfort and tracking performance need testing on actual hardware, particularly Safari/iPad. Gesture locomotion is a prototype rather than final surface-based climbing. No camera video is stored, but dependencies and model files are fetched from jsDelivr. Keyboard and touch controls remain available without a camera.

## Third-party libraries

Three.js (MIT); cannon-es (MIT); MediaPipe Vision Tasks, Hands and Face Detection (Apache-2.0). The room, objects, interface and code are original.

## Tracking regression checks

Run `node --test tests/tracking-core.test.mjs` to check independent single-hand assignment, identity continuity, adaptive smoothing, grip debounce, head/arm steering, sample-time movement, bounded prediction, hand visibility, metric finger landmarks, and clap/overlap detection. These tests use synthetic landmarks rather than physical camera footage.
