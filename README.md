# Yellow Room — Motion Lab (prototype 0.5.0)

An original first-person camera-controlled physics sandbox for developing a future horror game. The first milestone is deliberately a bright, yellow, empty test room with movable objects, no enemies or horror events.

## Deploy on GitHub Pages

Upload **the contents of this folder** to the repository root (including index.html, style.css, game.js, tracking-core.js, motion-core.js, range-core.js, pose-core.js, pose-worker.js, hand-worker.js, drag-core.js, hand-pose-core.js, .nojekyll). On GitHub, open Settings > Pages, select Deploy from a branch, select main and /(root), then Save. Open the HTTPS Pages URL.

## Run locally

Serve the files using a static web server, for example `python -m http.server 8000` and visit `http://localhost:8000`. Camera access requires HTTPS or localhost; opening index.html directly may fail.

Internet access is required to load the pinned Three.js, cannon-es, and MediaPipe Vision Tasks / Hands dependencies. The optional worker model is downloaded from Google's public MediaPipe model storage; frames never leave your browser. No API keys or backend are needed.

## Controls

Camera: select Start with camera, allow camera permission, face forward, and keep shoulders, elbows and hands in view. Relax your arms while facing straight ahead briefly. Automatic torso and palm calibration compensates for camera distance and small tracking drift. Press Recalibrate to reset hand scale and the drag clutch. The larger uncropped preview has a Smaller/Larger toggle. The webcam requests a higher-resolution native feed and the widest zoom setting if supported. Distance assist uses the full-frame body estimate to adapt a broad hand-search region and maps all fingertip landmarks back to full-camera coordinates; incomplete detections periodically trigger a full-frame search. No software detects real movement outside the physical camera view. Lower-body visibility is optional. When visible, up to 33 full-body landmarks are tracked and shown in green. There is a separate 21-point model for each hand. Both work locally in browser memory and no video is uploaded or recorded. Sit comfortably and keep movements small.

- Virtual shoulder, elbow and wrist positions are driven by full-body pose and fused with the independently detected hand landmarks. Torso-relative position and scale compensate for leaning, changing camera distance and moving in frame.
- Make a fist near a movable object to grab; open your hand to release. The thumb-index circle is reserved for camera control.
- Make a small movement before releasing to toss objects.
- Gently bring both open palms together to test clapping. The counter requires two visible palms with actual inward motion and contact. It never guesses from disappearing palms or changes the arm pose. A separate setting disables clap detection.
- With both hands free and separated, lift them in front around shoulder level, then sweep out, down and back toward your sides to move forward. Repeat the small motion. A new lift is required for each stroke. One-hand movements, claps, and grabs do not trigger walking. For view steering, relax the other hand and form an OK-style circle with thumb and index finger on either free hand, leaving at least two other fingers extended. Drag your hand to rotate the view, hold still to stop rotation, and open the circle to disengage. Circle-drag pauses walking and clapping. Head steering is disabled; no separate face model is run, leaving more resources for body and hand detection. Horizontal circle-drag rotation is approximately 3.6 times faster at the default sensitivity; vertical aiming remains controlled, and the turn sensitivity can be adjusted. The sweep recognizes a rapid change from a raised pair to an outward/downward return, and emits one bounded step even if the arms drop outside the frame.
- WASD or arrow keys move; Q/E turn; Space jumps. Drag the view to look. F grabs/releases with the right hand in non-camera mode; on touch use directional buttons and GRAB.
- Reset room restores all physics bodies. Help contains optional walking, circle-drag and clap toggles and turn/hand sensitivity.

## Limitations / next test

A normal monocular webcam cannot measure exact 3D body or hand position. MediaPipe Pose Landmarker Lite estimates 33 body landmarks with per-joint confidence and world coordinates; the separate Hand Landmarker estimates 21 points per hand. Body and hand workers do not queue old camera frames. The body worker benchmarks GPU versus CPU when necessary, adapts input resolution and frame rate and can fall back to a main-thread model if needed. The green preview skeleton shows visible body joints; legs and feet are tracked when in frame, but are not yet used for avatar locomotion. Anatomical wrist anchors help prevent handedness swaps. Finger retargeting fuses 2D silhouette with 3D metric depth, bounds abnormal segment stretching, and predicts rapid motion with a small capped offset. Wrist depth combines body pose and torso-normalized apparent palm size. Torso center and foreshortening-adjusted shoulder span adapt during movement, while the circle clutch anchors independently. Walking matches a forward/up lift followed by a rapid outward/downward/back sweep. Body and hand AI share the same event, compare raw shoulder-normalized wrist observations, optionally use depth to confirm the direction, and continue with visible elbows if wrist tracking drops. A raised pair arms the stroke even if the initial low pose is cropped out; disappearance by itself never starts walking. The raised phase prioritizes full-frame capture and faster body sampling when possible. The single shared event prevents double movement from asynchronous detectors. Clap-like convergence, occupied hands, stale results and missing pairs cannot initiate a stroke. Claps cannot override virtual hands or stop walking. The start position has a clear path past the table. Visible elbow and wrist joints stay connected to the arm segments; shoulder attachment pivots are hidden below the first-person viewport. Shoulder/elbow retargeting, gesture gating, bounded prediction and confidence-aware recovery keep visible arms stable. Finger tracking is still required for reliable grabs and claps; when it is missing the body model can preserve approximate arm positioning. No hidden joints are treated as reliable inputs. Device performance and monocular occlusion remain limiting factors; physical webcam testing on iPad and PC is needed.

## Third-party libraries

Three.js (MIT); cannon-es (MIT); MediaPipe Vision Tasks and Hands (Apache-2.0). The room, objects, interface and code are original.

## Tracking regression checks

Run `node --test tests/*.test.mjs` to check independent single-hand assignment, identity continuity, adaptive smoothing, grip debounce, head/arm steering, sample-time movement, bounded prediction, hand visibility, metric finger landmarks, strict clap contact and false-positive rejection, rapid two-hand sweep gestures and occluded-wrist recovery, full-body confidence gating, crossed wrist assignment, torso-relative calibration, single-arm steering, and tracking loss. These tests use synthetic landmarks rather than physical camera footage.


## Two-device mode (0.5.0)

1. On the iPad, open the game and choose **Connect iPhone tracker**.
2. On the iPhone, open `tracker.html` on the same HTTPS site. Enter the private code shown on the iPad, or open the copied pairing link.
3. Tap **Connect to iPad**. When connected, tap **Start camera tracking** and grant camera permission on the phone. Keep the tracker page open.
4. The iPad runs the game, showing a landmark-only motion preview. The phone runs the same hand and body models, with worker-first and Safari compatibility fallbacks.
5. Disconnect on either device to stop the session. If fresh motion packets stop arriving, the iPad cancels gesture movement and safely releases objects.

PeerJS 1.5.5 supplies public signaling for a WebRTC data connection. The camera itself stays on the iPhone; only quantized pose/hand coordinates, frame dimensions, sequence numbers and control messages travel. No camera feed or audio is transmitted or recorded. Internet access and a compatible normal network are required; public signaling availability and device-to-device WebRTC connectivity are not guaranteed. This is an experimental single-phone, single-player mode, not a full multi-camera motion capture system.
