# Yellow Room — Motion Lab (prototype 0.3.9)

An original first-person camera-controlled physics sandbox for developing a future horror game. The first milestone is deliberately a bright, yellow, empty test room with movable objects, no enemies or horror events.

## Deploy on GitHub Pages

Upload **the contents of this folder** to the repository root (including index.html, style.css, game.js, tracking-core.js, motion-core.js, range-core.js, pose-core.js, pose-worker.js, hand-worker.js, head-worker.js, .nojekyll). On GitHub, open Settings > Pages, select Deploy from a branch, select main and /(root), then Save. Open the HTTPS Pages URL.

## Run locally

Serve the files using a static web server, for example `python -m http.server 8000` and visit `http://localhost:8000`. Camera access requires HTTPS or localhost; opening index.html directly may fail.

Internet access is required to load the pinned Three.js, cannon-es, and MediaPipe Vision Tasks / Hands / Face Detection dependencies. The optional worker model is downloaded from Google's public MediaPipe model storage; frames never leave your browser. No API keys or backend are needed.

## Controls

Camera: select Start with camera, allow camera permission, face forward, and keep shoulders, elbows and hands in view. Relax your arms while facing straight ahead briefly. Auto calibration waits for stable head samples, preserves neutral during intentional turns and brief tracking gaps, and gently compensates for near-neutral drift. Press Recalibrate to explicitly reset steering neutral. The larger uncropped preview has a Smaller/Larger toggle. The webcam requests a higher-resolution native feed and the widest zoom setting if supported. Distance assist uses the full-frame body estimate to adapt a broad hand-search region and maps all fingertip landmarks back to full-camera coordinates; incomplete detections periodically trigger a full-frame search. No software detects real movement outside the physical camera view. Lower-body visibility is optional. When visible, up to 33 full-body landmarks are tracked and shown in green. There is a separate 21-point model for each hand. Both work locally in browser memory and no video is uploaded or recorded. Sit comfortably and keep movements small.

- Virtual shoulder, elbow and wrist positions are driven by full-body pose and fused with the independently detected hand landmarks. Torso-relative position and scale compensate for leaning, changing camera distance and moving in frame.
- Make a fist or pinch near a movable object to grab; open your hand to release.
- Make a small movement before releasing to toss objects.
- Gently bring both open palms together to test clapping. The counter reports recognized claps; very brief occlusion can be estimated from a recent converging pair.
- Raise both free hands in front of you, then sweep outward and downward together to walk forward. Repeat the small rowing circle. One-hand movements, claps, and grabs do not trigger walking. Head steering is now the default: face straight ahead briefly for auto calibration. Turn your head gently to steer the room, return to neutral to stop. Tilt up/down for a limited vertical look offset. Turn speed is capped; arm motion never turns the view. An independent dense 478-point face landmark tracker uses 3D face orientation, with simpler face detection and full-body head landmarks as fallbacks. The HUD reports the active source and steering direction.
- WASD or arrow keys move; Q/E turn; Space jumps. Drag the view to look. F grabs/releases with the right hand in non-camera mode; on touch use directional buttons and GRAB.
- Reset room restores all physics bodies. Help contains optional gesture and head movement toggles and hand sensitivity.

## Limitations / next test

A normal monocular webcam cannot measure exact 3D body or hand position. MediaPipe Pose Landmarker Lite estimates 33 body landmarks with per-joint confidence and world coordinates; the separate Hand Landmarker estimates 21 points per hand. Body and hand workers do not queue old camera frames. The body worker benchmarks GPU versus CPU when necessary, adapts input resolution and frame rate and can fall back to a main-thread model if needed. The green preview skeleton shows visible body joints; legs and feet are tracked when in frame, but are not yet used for avatar locomotion. Anatomical wrist anchors help prevent handedness swaps. Torso center and foreshortening-adjusted shoulder span adapt during movement, while deliberate head steering does not reset neutral. Rowing walking uses synchronized torso-relative wrist rising, outward separation and downward motion, rejecting missing or occupied hands. Visible elbow and wrist joints stay connected to the arm segments; shoulder attachment pivots are hidden below the first-person viewport. Shoulder/elbow retargeting, gesture gating, bounded prediction and confidence-aware recovery keep visible arms stable. Finger tracking is still required for reliable grabs and claps; when it is missing the body model can preserve approximate arm positioning. No hidden joints are treated as reliable inputs. Device performance and monocular occlusion remain limiting factors; physical webcam testing on iPad and PC is needed.

## Third-party libraries

Three.js (MIT); cannon-es (MIT); MediaPipe Vision Tasks, Hands and Face Detection (Apache-2.0). The room, objects, interface and code are original.

## Tracking regression checks

Run `node --test tests/*.test.mjs` to check independent single-hand assignment, identity continuity, adaptive smoothing, grip debounce, head/arm steering, sample-time movement, bounded prediction, hand visibility, metric finger landmarks, clap/overlap detection, full-body confidence gating, crossed wrist assignment, torso-relative calibration, single-arm steering, and tracking loss. These tests use synthetic landmarks rather than physical camera footage.
