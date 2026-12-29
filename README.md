# Yellow Room — Motion Lab (prototype 0.1)

An original first-person camera-controlled physics sandbox for developing a future horror game. The first milestone is deliberately a bright, yellow, empty test room with movable objects, no enemies or horror events.

## Deploy on GitHub Pages

Upload **the contents of this folder** to the repository root (including index.html, style.css, game.js, .nojekyll). On GitHub, open Settings > Pages, select Deploy from a branch, select main and /(root), then Save. Open the HTTPS Pages URL.

## Run locally

Serve the files using a static web server, for example `python -m http.server 8000` and visit `http://localhost:8000`. Camera access requires HTTPS or localhost; opening index.html directly may fail.

Internet access is required to load the pinned Three.js, cannon-es, and MediaPipe Holistic dependencies. No API keys or backend are needed.

## Controls

Camera: select Start with camera, allow the browser's camera permission, face forward with both shoulders in frame, and click Calibrate with your hands open. Camera frames stay in browser memory and are not uploaded or recorded by this app. Move gently while seated with clear space.

- Move a hand to position the corresponding virtual hand. Depth is estimated from hand apparent size and pose.
- Make a fist or pinch near a movable object to grab; open your hand to release.
- Make a small movement before releasing to toss objects.
- Open-hand backward strokes move forward. Small head turns shift the view.
- WASD or arrow keys move; Q/E turn; Space jumps. Drag the view to look. F grabs/releases with the right hand in non-camera mode; on touch use directional buttons and GRAB.
- Reset room restores all physics bodies. Help contains optional gesture and head movement toggles and hand sensitivity.

## Limitations / next test

A normal monocular webcam cannot measure precise 3D hand position. This version estimates depth, includes tracking-loss safeguards, and uses an adjustable reach mapping. The camera, comfort and tracking performance need testing on actual hardware, particularly Safari/iPad. Gesture locomotion is a prototype rather than final surface-based climbing. No camera video is stored, but dependencies and model files are fetched from jsDelivr. Keyboard and touch controls remain available without a camera.

## Third-party libraries

Three.js (MIT); cannon-es (MIT); MediaPipe Holistic (Apache-2.0). The room, objects, interface and code are original.
