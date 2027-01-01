# Sector Zero — Two-minute Survival (v31)

The facility is now a survival horror round. **The only win condition is staying uncaught for 120 active seconds.** There are no keycards, required pickups, missions, attacks or escape objectives. Start Survival or choose Explore Facility for the non-combat, enemy-free environment preview.

- A single original automaton, the Warden, patrols and investigates noise, sees along clear sightlines, remembers your last location, opens closed bulkheads and follows through the lift. It cannot fit inside crawl ducts. Being found ends the round with a non-graphic result screen.
- Sprint with ZL or Shift; stamina drains and regenerates when you rest. Crouch with B or C. Hide using A/E at marked accessible lockers, furniture or storage alcoves, and press A/E to leave. Hiding uses concealed camera framing adjacent to the relevant furniture, not a full animated locker interior.
- Flashlight with L/F, inventory X/I, optional noise emitter R/Q. Two emitters per round; no pickups are required.
- Optional locally synthesized spatial creature footsteps, ventilation, mechanical sounds, and on-screen emergency notices. Original first-person gloves and flashlight render separately from the world.
- All three previously built floors, doors, lift, live CCTV, lights, terminals and sharp graphics settings remain. Menus/hidden tabs pause the round; interacting with terminals or the elevator does not pause survival.
- Use the original controller mapping settings if needed. The physical paired iPad A/B correction from v30.1 remains.

---

# Sector Zero — Interactive Facility Expansion (v30)

The environment preview now has three original connected underground floor plans: B01 research and containment (original floor retained), B02 engineering and logistics, B03 restricted archive. Each has its own layout, furniture, power state, working bulkheads, lift, ventilation bypass and surveillance views. There are 270 walkable/map cells and 54 animated standard bulkheads across the three floors (plus six duct mouths). No enemies, combat or missions have been added.

- Use A or E when the interaction prompt appears. Bulkheads slide open/closed and collision follows their opening; they reopen if someone obstructs a moving door. Hold B or C to crawl into a ventilation duct. You remain crouched inside.
- The lift is located east of the main service corridor; enter the car, face the panel and select B01, B02 or B03. Lift travel uses an interior transition, with each floor's state retained.
- Security desks open live rendered camera feeds for the current floor. Terminals contain original research/maintenance notes. Power panels let you switch emergency circuits and restore main power. Periodic outages use steady emergency lighting.
- Enable Ambient sound & footsteps in Controls to hear local synthesized non-musical machinery and spatial effects.
- Sharper 1024-pixel procedural surface textures/signs, anisotropic filtering, antialiasing and the High quality option (up to 2x device pixel ratio). Balanced/Performance modes are available if a device struggles.
- Run `node --test tests/*.test.mjs` to verify floor connectivity, interactable access, collision, door safety and regressions.

---

# Sector Zero — Facility Preview (v29)

The Gilla repository now opens an original first-person underground research complex. This is an environment-only build: there are no monsters, missions, combat, timers or VR/camera tracking.

- Explore a 44 × 36 m floor plan with eight distinct rooms and connected service corridors (80 floor cells, 14 open bulkhead doorways).
- Security consoles, laboratory instruments, empty glass containment chambers, medical beds, utility pipes, shelving and power equipment are constructed from original procedural geometry. Textures and signs are generated locally; there are no purchased assets.
- Left stick moves, right stick looks, ZL sprints, L toggles the flashlight, and B crouches. Existing stick mappings are imported where possible; remap individual Joy-Con inputs in Controls if needed. Keyboard and touch are also supported.
- Choose performance, balanced or high render quality, adjustable look sensitivity, reduced camera motion and optional non-musical machinery ambience. No camera or headset is required.
- The previous [Gilla escape build](gilla-escape.html), [practice room](practice-room.html) and controller tester remain accessible. The original implementation is retained.
- Run `node --test tests/*.test.mjs` for the movement, collision, accessibility and regression tests.

---

# v28 — Gilla: The Unknown Halls

The main game is an original non-graphic escape round in a procedural 9-by-9 yellow-room labyrinth. All attack and mannequin-disassembly mechanics have been removed.

- Survive **120 active seconds**, starting with the Start round button. Five friendly green ape bots spread out, regroup and flee the pursuing shadow creature.
- Standard doorways connect the entire maze. Additional gold-edged narrow passages admit the player and bots but are physically too small for the pursuer. Maze walls, floor contacts and virtual hands are collision-constrained.
- The pursuer uses line of sight, noise awareness, recent target memory and graph-based navigation. It can sprint at 6.15 virtual metres/second, search corners and pursue different targets.
- Each capture briefly stops you, gives you a short escape window, and adds a visible purple lock band to an intact hand. The first two captures reduce movement speed; the third ends the round. No dismemberment or injury depiction.
- Use the established camera-free Joy-Con ZR preparation, ZL repeated push, independent arm sticks and iPad orientation. Touch and keyboard controls remain available.
- For this first maze round, wall-climbing and object pickups are disabled so the pursuer's navigation and shortcut boundaries remain predictable. The [practice room](practice-room.html) preserves wall climbing and toggle-grip movable objects, without the mannequin or attack system.
- The game pauses during mapping, avatar inspection or backgrounding. Restart starts a fresh round. Play seated with the display visible; all movement is virtual.

# v26 — controller feel update

Arm sensitivity defaults to 65%, with a larger deadzone, gentle curved stick response, and a per-second wrist speed limit. Adjust sensitivity independently of push strength. ZR extends the arms into a longer reach; the sticks still aim the hands independently. The “Aim extended hands” checkbox optionally locks the prepared hands straight forward. During floor contact, the virtual hands remain anchored until release.

Rapid ZL taps while holding ZR now progressively build speed toward a bounded target velocity, retaining momentum through shallower hops instead of repeatedly stacking full impulses. Only a recent real press may be buffered, and releasing held preparation cancels an unused buffered push. A tapped preparation still supports a single later push. Camera-based and expedition controls retain the previous movement profile.

# Gilla — v25 controller-only sandbox

The [main game](index.html), [yellow room](joy-room.html), and [phone entry](phone.html) now use controller buttons and independent thumbstick-driven virtual hand poses. No webcam, marker calibration, or camera permission is needed. The earlier camera build remains available in [camera-room.html](camera-room.html).

- Each stick aims its own hand. A fixed-length two-bone rig, bounded reach and continuously oriented wrists prevent visual stretching and abrupt bending. Open fingers are nearly straight, grip gradually curls all three joints, and floor contact flattens palms.
- ZR prepares both hands. Tap ZL for a contact-driven forward hop; faster taps build momentum. Alternate L and R near a virtual wall to climb.
- Hold the left Joy-Con **up arrow** or right X to grip objects; release to drop them. Aim each hand with its stick.
- Enable orientation to look around with the iPad; recenter to level view. Touch drag and keyboard remain available.
- Recognized paired controllers use standard mappings; unknown raw devices can be mapped in Controller setup. Custom mappings persist locally. Use Inspect avatar to see both arms from outside. The Windows IMU relay and physical positioning are deferred; the browser does not infer actual hand positions from the sticks.
- Play seated with the display visible. Movement, climbing and hand contact are virtual.

# Gilla — The Relay Station (original campaign)

The root page now opens an original first-person relay-station expedition. The previous controller practice room is still available at [joy-room.html](joy-room.html), and the motion diagnostic at [joy-motion.html](joy-motion.html).

### Objective
Explore the Archive, Cooling, and Signal wings. Collect each colored power cell, install it in its matching console, then reach the emergency exit in the north-east wing. A roaming mechanical sentinel can search for nearby sound and light; if it finds you, you return to your checkpoint with powered relays retained. Signal beacons distract it. Optional shift logs include one on the marked virtual climbing wall. Explore mode disables the sentinel.

### Controls
- Joy-Cons: ZL/ZR independently extend their virtual arms; short downward motions produce a forward hop. Alternate hands to chain hops. Known paired gamepads expose face buttons for interaction, flashlight, and beacon. Use the on-screen buttons if your gamepad layout differs.
- Touch: hold the direction arrows to hop; drag the game view or use turn arrows. Use the Interact, Drop, Light, Beacon and Climb controls.
- Keyboard: WASD/Space hop, arrows turn/look, E interact, Q drop, F light, B beacon, M map, C climb, Esc pause. Tap Full screen for the larger viewport.
- Camera and device orientation are optional, explicitly enabled. The game can be played while seated with small controller motions, or without any camera using touch/keyboard. No actual jumping, floor contact, or climbing is required.
- Saved checkpoints and best completion time are stored locally in the browser. Audio is opt-in and generated locally (quiet ventilation, beacon/power/interaction cues).
- Procedural original station geometry and textures, instanced static walls/floors/props, a bounded mobile light budget and dynamic pixel ratio. Three.js r160 remains the existing renderer dependency.

# Main controller game update

The root page and phone page now open the improved controller-powered room directly; the earlier motion-only test remains at [legacy-movement.html](legacy-movement.html), and the old phone prototype at [legacy-phone.html](legacy-phone.html). The standalone diagnostics are still at [joy-motion.html](joy-motion.html).

Start the camera to automatically calibrate both distinct controller colors: hold each marker in its labelled region and gently move each controller. Calibration uses moving connected regions, color, shape and size rather than accepting arbitrary static colored objects. Known paired Joy-Con devices use the verified ZL/ZR mappings; unfamiliar layouts prompt for individual triggers. Camera loss holds each visual arm briefly and then returns it to a rest pose; it never drives movement. Manual calibration remains available for unusual colors. Push or pull gently backward/down at any comfortable camera height with the trigger held, and use Practice climb to begin close to the virtual climbing panel. Device orientation remains the only view control. This is a seated screen-based virtual test; the color-based detector cannot guarantee identity for visually indistinguishable moving objects.

# Joy-Con movement room

Open [joy-room.html](joy-room.html) on the phone or tablet where both Joy-Cons are paired. Use the camera/trigger setup below the practice room; calibrate the markers and set neutral depth. Enable orientation by tapping the motion permission button, then keep the device still while it calibrates. The view is controlled only by device orientation, not joystick steering. Seated test: place a tracked hand in the lower camera region and hold ZL or ZR to contact the virtual floor, then gently draw the controller backward; release to reposition. Near the far green climbing panel, grip while the virtual hand reaches the wall and gently pull downward. Tracking loss, trigger release and device rotation stop contact-based travel. Depth is estimated from marker size, and climbing is an experimental virtual interaction. No real-world running, jumping, or climbing is required. The original game and standalone tracking lab remain available.

# Joy-Con motion lab

Open [joy-motion.html](joy-motion.html) on a camera-equipped device paired with both Joy-Cons. Use a stationary camera and stay seated in front of the display. Choose the front or rear camera with the switch button (changing cameras clears the two color calibrations but keeps trigger mappings). Start the camera and calibrate each hand by tapping a bright, distinct solid color patch on its controller in the preview. If the colors are identical or gray, use contrasting removable colored markers. Map ZL and ZR by pressing each trigger when prompted. Set neutral depth with both markers visible. The preview shows measured marker centroids; the virtual hands are camera-relative projections with simplified arms and approximate depth from apparent marker size. This is a local color-tracking experiment, not full 3D pose tracking or AI reconstruction. When a marker or controller signal is missing, its corresponding measurement or trigger becomes inactive. It does not drive locomotion or climbing. Copy the report after a test to share detection and mapping statistics. Video stays on-device.

# Controller compatibility test

Open [controller-test.html](controller-test.html) on the device where the Joy-Cons are paired. The page shows the browser's actual visible Gamepad devices, raw button/axis values, and axis ranges. Test ZL and ZR independently: the result distinguishes two separate browser devices, a single grouped controller with distinct trigger inputs, or the same input. Copy the report to plan device-specific bindings. No camera, motion sensor access, or gameplay modifications are part of this diagnostic.

# Single-phone lab v0.8.7

Open [phone.html](phone.html) for a separate, seated handheld test. The original two-device mode remains on the main page. Rear-camera selection starts with the browser's environmental camera, lists available devices after permission, and selects an explicitly named ultra-wide lens if exposed. If the browser reports a zoom range, the minimum is requested. The UI distinguishes verified ultra-wide reports from unknown lens selections.

On-device hand landmarks estimate wrist range without shoulder visibility. The existing fixed-length anatomical arm solver reconstructs elbows, preserves the visible finger skeleton, predicts a brief bounded wrist movement on occlusion, and then relaxes to rest. Predictions never enter the gesture detector. One visible hand can still move the avatar; touch controls and screen drag remain available even without camera permission. Strong device motion (when sensors are enabled) suppresses new gesture input. This is a monocular estimate, not measured 3D tracking. Test only seated and handheld. Hardware lens availability and actual iOS tracking must be confirmed on-device.

# Movement lab v0.8.6

The main page is now a deliberately empty 80 × 80 m yellow movement test, with only the avatar, floor grid, camera pairing and controls. The previous v0.8.3 sandbox remains at [sandbox.html](sandbox.html).

- Open palms can make small backward or downward strokes at any comfortable hand height. One hand, alternating hands, or simultaneous pushes create short velocity-scaled virtual forward arcs; a single stroke now travels much farther. Fresh repeated strokes add immediate horizontal impulse, with one bounded continuation across a landing when a new mid-air stroke was detected. Speed is capped at 12.5 virtual m/s and no new strokes means the avatar comes to rest.
- The avatar wrists follow the existing shoulder-relative 3D tracker and fixed-length arm solver without virtual floor planting or viewport constraints. Hands naturally leave the view when lowered or moved aside.
- Use iPhone pairing and iPad Device look, index steering, or screen drag. Test the virtual arc with Space or HOP without camera access. Keep feet stationary.
- The movement detector verifies at least two directional wrist intervals, net displacement, raw camera evidence, and tracking quality before accepting a push. Single-frame jumps, closed palms, direction reversals and reacquisition cannot independently launch the avatar. A mid-air stroke must be recent to carry momentum into a new arc. The detector uses raw timestamped wrist samples and pose fallback. The rendering loop integrates the arc in bounded substeps without loading the rigid-body engine or props. Camera depth is estimated, and live device responsiveness still requires testing.

## Archived sandbox documentation

# Yellow Room — Motion Lab (prototype 0.8.3)

An original first-person camera-controlled physics sandbox for developing a future horror game. The first milestone is deliberately a bright, yellow, empty test room with movable objects, no enemies or horror events.

## Deploy on GitHub Pages

Upload **the contents of this folder** to the repository root (including index.html, style.css, game.js, tracking-core.js, motion-core.js, range-core.js, pose-core.js, pose-worker.js, hand-worker.js, drag-core.js, hand-pose-core.js, .nojekyll). On GitHub, open Settings > Pages, select Deploy from a branch, select main and /(root), then Save. Open the HTTPS Pages URL.

## Run locally

Serve the files using a static web server, for example `python -m http.server 8000` and visit `http://localhost:8000`. Camera access requires HTTPS or localhost; opening index.html directly may fail.

Internet access is required to load the pinned Three.js, cannon-es, and MediaPipe Vision Tasks / Hands dependencies. The optional worker model is downloaded from Google's public MediaPipe model storage; frames never leave your browser. No API keys or backend are needed.

## Controls

Camera: select Start with camera, allow camera permission, face forward, and keep shoulders, elbows and hands in view. Relax your arms while facing straight ahead briefly. Automatic torso and palm calibration compensates for camera distance and small tracking drift. Press Recalibrate to reset hand scale and the drag clutch. The larger uncropped preview has a Smaller/Larger toggle. The webcam requests a higher-resolution native feed and the widest zoom setting if supported. Distance assist uses the full-frame body estimate to adapt a broad hand-search region and maps all fingertip landmarks back to full-camera coordinates; incomplete detections periodically trigger a full-frame search. No software detects real movement outside the physical camera view. Lower-body visibility is optional. When visible, up to 33 full-body landmarks are tracked and shown in green. There is a separate 21-point model for each hand. Both work locally in browser memory and no video is uploaded or recorded. Sit comfortably and keep movements small.

- Virtual shoulder, elbow and wrist positions are driven by full-body pose and fused with the independently detected hand landmarks. Torso-relative position and scale compensate for leaning, changing camera distance and moving in frame.
- Make a fist near a movable object to grab; open your hand to release. Point one index finger and slide gently to turn the camera, or enable Device look on the iPad.
- Make a small movement before releasing to toss objects.
- Gently bring both open palms together to test clapping. The counter requires two visible palms with actual inward motion and contact. It never guesses from disappearing palms or changes the arm pose. A separate setting disables clap detection.
- Move with short backward strokes of one open palm or both palms facing the floor. Alternate or use the same hand repeatedly. The live Traction slider scales virtual motion relative to the measured backward wrist velocity. The active low palm is projected onto a fixed virtual floor point, and the avatar moves opposite the tangential wrist velocity. The optional virtual ground-contact feature plants the long-armed avatar’s palms on the virtual floor during each detected stroke, without changing camera height. Keep your feet still. Forward recovery, mostly sideways motions, virtual grabs, and stationary hands do not earn momentum. The avatar stays on the floor. Jumping, bounding, wall-launching and climbing are disabled. No physical walking, wall contact or forceful swinging is needed.
- WASD or arrow keys move on the floor. Tablet orientation or index steering turns the view. F grabs/releases with the right hand in non-camera mode; on touch use directional buttons and GRAB.
- Reset room restores all physics bodies. Help contains optional palm movement and clap toggles and turn/hand sensitivity.

## Limitations / next test

A normal monocular webcam cannot measure exact 3D body or hand position. MediaPipe Pose Landmarker Lite estimates 33 body landmarks with per-joint confidence and world coordinates; Hand Landmarker estimates 21 points per hand. Body and hand workers do not queue old camera frames. Locomotion uses only intentional backward strokes with an open horizontal palm. Instantaneous palm-size changes relative to the torso estimate backward strokes. Each hand contributes independently to continuous contact velocity. Speed is capped, physics integrates on bounded render substeps, and stale or released contacts quickly stop. A recent verified open palm can be bridged briefly by a newly observed body wrist if finger landmarks disappear. Raised hands no longer trigger any jump. Body landmarks provide backup wrist tracking, and the avatar stays at a fixed floor height. Hand retargeting and camera steering are independent. Device performance and monocular occlusion remain limiting factors; physical webcam testing is needed.

## Third-party libraries

Three.js (MIT); cannon-es (MIT); MediaPipe Vision Tasks and Hands (Apache-2.0). The room, objects, interface and code are original.

## Tracking regression checks

Run `node --test tests/*.test.mjs` for tracking, pairing, gesture, palm locomotion, and arm/hand retargeting unit tests. Tests use synthetic landmarks rather than physical camera footage.


## Two-device mode (0.5.0)

1. On the iPad, open the game and choose **Connect iPhone tracker**.
2. On the iPhone, open `tracker.html` on the same HTTPS site. Enter the private code shown on the iPad, or open the copied pairing link.
3. Tap **Connect to iPad**, then approve the connection on the iPad. When connected, tap **Start camera tracking** and grant camera permission on the phone. Keep the tracker page open.
4. The iPad runs the game, showing a landmark-only motion preview. The phone runs the same hand and body models, with worker-first and Safari compatibility fallbacks.
5. Disconnect on either device to stop the session. If fresh motion packets stop arriving, the iPad cancels gesture movement and safely releases objects.

PeerJS 1.5.5 supplies public signaling for a WebRTC data connection. The camera itself stays on the iPhone; only quantized pose/hand coordinates, frame dimensions, sequence numbers and control messages travel. No camera feed or audio is transmitted or recorded. Internet access and a compatible normal network are required; public signaling availability and device-to-device WebRTC connectivity are not guaranteed. This is an experimental single-phone, single-player mode, not a full multi-camera motion capture system.

Version 0.5.2: feet can be outside frame; movement uses alternating knee lift only. Arm rendering transfers the observed shoulder/elbow/wrist triangle to the displayed endpoints, preserving straightness and bend direction without independently clamping the elbow.

Version 0.5.3: phone uses adaptive source-pixel crops for distant body and hand inference, remaps landmarks to full-frame space, and periodically searches for missing detections. Clear knee lifts start on the first high-confidence onset; marginal lifts still require confirmation. Camera and network latency remain hardware-dependent.

Version 0.5.4: walking earns limited distance proportional to actual upward knee excursion, rather than a fixed-duration movement pulse; rendered arm segments follow measured directions with fixed lengths and no forced wrist viewport clamp while pose is available.

Version 0.5.5: compact default preview, six-character expiring pairing code and explicit iPad approval, rear camera choice and native wide-aspect request, faster adjustable stride distance, and screen-confirmed straight arm/finger reconstruction. Head landmarks are not required; the pose model still requires a visible torso.

Version 0.5.6: forward depth-based reach correction, overlapping-hand uncertainty hold, recent local-wrist release velocity, head-controlled camera with hand fallback, crouch-height adjustment, ankle-confirmed airborne detection, and a virtual Jump button. Face and both ankles must be visible for head and airborne tracking respectively. Keep the screen visible; the virtual jump button avoids a physical jump.

Version 0.5.7: camera-relative first-person arm rendering with a rigid viewport fit; face-relative head measurement with sample filtering, a neutral dead zone, speed limits and smoother crouch height. Circle steering is opt-in to avoid accidental camera motion.

Version 0.5.8: fixed shoulder anchors with rigid rotation-based visibility correction, deflection head steering, improved partial-face tracking, and a third-person full-body avatar view. Missing joints are not inferred in the avatar when tracking is active.

Version 0.5.9: removed head-controlled camera turning. Camera yaw and pitch now respond only to intentional screen drag, Q/E or touch turn buttons, or the optional circle-and-drag clutch. Full-body tracking, crouching and other existing controls remain.

Version 0.6.0: original Gilla-branded first-person horror test room, joystick-only camera steering (thumb-index clutch, held deflection), and independent open-palm arm pushes with virtual surface traction. No real surface contact needed. Keyboard/touch translation remains fallback; head, touch drag, and keys do not turn camera.

Version 0.6.1: longer palm-push displacement with retained capped movement budget, walking/repositioning suppression from lower-body and torso motion, and an independent multi-frame airborne detector requiring both visible ankles and torso. Jump button remains the reliable grounded alternative.

Version 0.6.2: hip/knee-only forward locomotion, rapid calibration, longer bounded stride budgets and adjustable travel; fingertip-relative steering with a stationary stop; wrist-driven inverse kinematics and raw-frame virtual object tosses. Automated trajectory tests are synthetic; phone and tablet hardware still require live testing.

Version 0.7.0: swept virtual hand contacts, bounded impulses for loose objects, grasp offsets, dual-hand transfer and carried-prop collision, a fingertip door button and interaction station, upright tracked lower body with estimates for hidden feet, avatar preview, and small collision-checked camera lean. No physical objects or surfaces are required.

Version 0.7.1: shared yaw-only torso/shoulder frame; near-vertical downward view; lighter avatar materials; virtual room-wall and practice-hold climbing with bounded wrist pulls; optional planar reflector; light switch, small-object pinch, adaptive palm calibration and bounded motion prediction. Virtual climbing requires no physical climbing or wall contact.

Version 0.7.2: continuous single-pass arm retargeting with a persistent elbow plane, smaller proportional fixed-length arms, tracking-to-wrist correction, instanced digits and room decorations, swept-contact broadphase, adaptive pixel budget, lower preview resolution, inference input budgets, optional mirror/shadows off by default.

Version 0.7.3: alternating horizontal-palm rowing locomotion with bounded momentum and virtual wall pushes; grip any nearby vertical wall surface; direct shoulder-relative hand targeting, radial arm interpolation, coherent metric hand skeleton, wider first-person field of view; fingertip contacts no longer deform fingers. The two-device setup is unchanged.

Version 0.7.4: independent one-hand, repeated-hand and simultaneous two-hand propulsion; stroke-speed-dependent acceleration; high-response continuous render-frame momentum; separate two-hand virtual jump gesture; phone capture timestamps reduce arrival-time jitter and hand inference is prioritized. Physical force is not measured, and all movement and jumps are virtual.

Version 0.7.5: live adjustable travel distance (0.2×–4.0×, default 1.0×), bounded displacement rather than long coasting; virtual ground-contact crouch and reachable planted wrist constraints with a contact shadow; faster requested phone capture (up to 60 FPS when supported), earlier full-frame reacquisition, and verified brief pose fallback for blurred hand frames. Feet remain stationary; the ground stance is a virtual animation only.

Version 0.7.6: reliable dual-path virtual jump recognition from detailed hand or full-body wrist landmarks; brief occlusion tolerance, relaxed chest-to-shoulder hand preparation, one-shot deduplication, short landing buffer, and visible Ready/Jump detected feedback. No real jump is required.

Version 0.7.7: independent relaxed-palm rows use depth and wrist displacement, raw body-pose fallback, explicitly armed two-hand virtual jump, clear test spawn, original long-armed compact creature rig, stable camera without auto-tilt during floor contact, and a more responsive 1.8× default travel setting.

Version 0.7.8: one asynchronous motion controller arbitrates hand and body observations, with exclusive high-hold virtual jump and low palm strokes; reduced-distance shoulder calibration; index turning independent from the other hand; bounded continuous acceleration and glide; one non-sliding virtual floor anchor per stroke. No physical jumping, walking, wall contact, or fast swinging is needed.

Version 0.7.9: short, low virtual bounds triggered by verified palm strokes replace continuous slide locomotion. A single or combined push launches one forward arc; alternating strokes can reserve the next arc and carry speed. A bound follows the view direction at launch, with modest physical lift, landing, a fixed virtual palm contact, and a subtle tucked-limb pose. The larger jump remains an independent high-hand gesture; feet stay stationary.


Version 0.8.0: optional tablet motion look uses local device orientation events for relative yaw and pitch, without rolling the horizon. Tap Device look and allow motion permission if prompted; the current tablet pose becomes the reference. Recenter view preserves the current in-game heading, and switching screen orientation rebases automatically. Both hands stay available for motion capture while this mode is active. Turn the mode off to restore index steering. Use it while seated or stationary with the display in sight; no headset or physical jumping is needed.


Version 0.8.1: walk-only gameplay. Removed jump gestures, touch/keyboard jump, bounded hops, wall launches and climbing from the active game. The walk controller prioritizes short measured backward motion with either or both hands, accepts relaxed lower-than-shoulder strokes, accelerates and brakes at render-frame speed, and discards stale travel. The avatar walks at fixed floor elevation and the camera no longer changes height with locomotion. The walking animation uses actual horizontal distance, while the phone's arm tracking and tablet motion look are preserved. Optional virtual palm planting defaults off so tracked arms stay closer to observed movement.


Version 0.8.2: spatial wrist fusion. Raw timestamped body observations estimate shoulder scale, calibrated arm length and elbow direction. Detailed wrist rays are reprojected at an estimated depth based on camera-relative body pose and orientation-corrected palm size; stale body depth yields to new hand evidence. The resulting shoulder-relative wrist drives the fixed-length arm solver directly, independent of walking and device look. Per-bone finger lengths remain calibrated through palm rotation and temporary missing metric landmarks. Raw anatomical wrist matching supports more distant and crossed hands; ambiguous overlap holds the last reliable identity and falls back to body wrists. Throw sampling uses the same spatial wrist when available. Single-camera depth is still an estimate (the tracker does not have true range sensing or camera intrinsics); physical iPhone/iPad testing is necessary.


Version 0.8.3: continuous grounded virtual palm traction replaces the queued gesture travel controller in the active game. The drive consumes timestamped, calibrated wrist estimates (not the visually predicted or straight-arm-corrected positions), with independent hand/body stream histories. Low palms are projected onto reachable, persistent in-game floor contacts; backwards tangential wrist velocity translates the avatar oppositely at bounded speed. Returning forward, lifting, gripping, overlap, stale observations and unreachable contact release traction. Motion is integrated at bounded substeps independently of the inference rate, with quick acceleration and braking. Both contacts reinforce movement; jumps, wall launches and physical walking remain unnecessary and disabled. The visible planted-palm rendering is optional. Camera depth remains an estimate.

Controller room tracking update: blue-left/red-right Joy-Cons are acquired independently during ordinary visible motion, with no marked zones or neutral pose required. Unknown controller trigger mappings can be identified once and saved locally. Cropped components are ignored at camera edges; reacquisition requires continuity, and held/stale visual wrists cannot drive locomotion. Wrist targets now use the viewport's perspective and pitch, and pressing a trigger no longer snaps the hand to a virtual surface. Virtual locomotion uses the camera sample interval, independent grip strokes, and a bounded live velocity. Release or tracking loss brakes motion; seated small controller motions are sufficient. Single-camera depth and controller rotation remain estimates.

Controller hop update: holding ZL/ZR independently extends the selected virtual arm toward its measured direction. A short, verified downward controller motion produces a single bounded forward-and-up arc that lands before the next hop. A held controller can re-arm after lifting back up, and alternating hands may queue one verified stroke for the next landing. Depth changes or sideways movement do not launch a hop. Stronger virtual hop power increases distance, and the strength slider allows adjustment without larger physical motions. Tracking loss or rapid view turns cancel horizontal travel and queued strokes; no actual jump or floor/wall impact is necessary. The original virtual climbing-wall mode still uses a grip and small pull-down motion.

Relay Station performance follow-up: fixed-step simulation substeps preserve hop travel and game timing at lower graphics frame rates; visual quality adapts separately. Static equipment remains batched, with simpler architecture materials and fewer local lights. The camera scanner can run in a same-origin local Web Worker with one frame in flight, and video-frame callbacks decouple capture cadence from drawing when supported. Timed-out and outdated camera frames are discarded; the original inline scanner stays available as a compatibility fallback. Three optional supply packs refill beacon charges and are included in saved checkpoints. Each wing has distinct equipment, colored circuits, and clearer map symbols.

Monkey avatar update: the controller room and Relay Station now share an original moss-green, long-armed primate avatar. A continuous swept surface connects shoulder, elbow and wrist; individual tapered fingers bend at three knuckles with mirrored thumbs. The head is hidden from the first-person camera, while the connected torso remains visible when looking down. Inspect avatar pauses expedition simulation and shows the real animated character model in a neutral studio. The existing tracking, IK and movement physics are unchanged. Finger curl is animated from the grip trigger, not individual finger tracking.

Contact physics update: the programmed hop distance, fixed arc and one-slot queued hop are replaced with a velocity-based simulation. Fresh controller strokes plant finite-reach world-space virtual wrists, add directional impulses, and use gravity, bounded momentum and ground friction to land. Stronger or repeated strokes alter velocity immediately; simultaneous strokes combine with a capped contribution. A small vertical component establishes a deliberate floor stroke; diagonal movement steers opposite the measured lateral motion, and size-derived depth is used only in a confirmed stroke (not alone for free-floor locomotion). Ordinary reachable walls can support virtual recoil and marked walls retain climbing. Planted wrists remain at their world points until released or out of reach, and palm orientation follows the surface. Tracking loss or turning cancels controller-origin travel, while a released trigger allows an existing short airborne arc to land. Capture snapshots are buffered for up to six frames/150ms, then applied once at their capture times within bounded physics substeps. The practice room has camera-free touch and keyboard controls, adaptive render resolution, speed feedback and the same physics as the expedition. Monocular depth and physical device responsiveness still require on-device testing. All gestures can be performed seated with small motions; no actual reaching toward the floor, jumping or wall contact is required.

### Controller detection reliability update

Blue/cyan and red/orange/pink controller shells are acquired independently, including muted lighting and small visible components. If a color is visible but the hand has not been confirmed, holding its mapped trigger and making a gentle seated motion lowers the acquisition threshold. Trigger input alone cannot create a tracked hand or apply motion. Candidate continuity rejects stationary background objects and edge-clipped components; manual identification uses the tapped component when available. The camera diagnostics distinguish no color detected, color detected awaiting confirmation, and camera frame delivery stalls. A frame callback watchdog and background-scanner fallback keep single-camera capture responsive on browsers that throttle the video callback or worker. The native video remains rendered underneath the processed preview. Images are processed locally, not stored or uploaded. Color tracking is not full 3D controller tracking; similar moving objects, poor lighting and occlusion can still cause loss.

### Continuous live camera fix

The Joy-Con camera lab now displays the native video element under a transparent tracking overlay. The game keeps a small actual live video dock outside the collapsible setup (inside the fullscreen target), plus its sampled tracking preview. A separate 30 Hz capture timer reads the MediaStream rather than waiting for a video clock or render callback; changing pixels or an advancing decoded-frame counter are accepted, while duplicate polls cannot repeatedly drive locomotion. Camera health and the tracking report distinguish a stalled video, playback pause, and live frames. The existing authorized stream is reattached once if capture stalls; Restart camera reconnects it explicitly. Capture is stopped when the page is left or Stop is pressed.

### Continuous arm and reacquisition update

Controller identities follow calibrated colors, never their horizontal order. After the first three clearly separated observations the camera projection auto-aligns to the anatomical left and right hands; a voluntary **Flip hand view** control can correct an unusual camera placement. Once aligned, crossing the controllers cannot change identity. At the image boundary an already locked controller may supply a visual-only partial observation. The rig keeps an estimated pose for a brief, bounded prediction interval, then holds it indefinitely during loss; the next real measurement blends back in. These inferred visual poses, partial components, stale frames and reconnects never authorize locomotion. An off-camera controller cannot be measured by a single camera, so the held pose is explicitly labeled. Wrist and elbow positions are constrained to their own side of the avatar, with a nearly straight trigger extension and a less folded open-arm posture. Deliberately crossing in front of the torso is therefore limited in this prototype. The capture timer uses optional native presented-frame notifications only as additional liveness evidence; it continues to sample pixels independently, with bounded retry/backoff on genuine video stalls.

### Red controller identity and background rejection

The camera scanner now maintains component identities and estimates small camera translations from non-controller scene texture. Stable scene patches, including red/brown furniture moving with the camera, cannot qualify for automatic acquisition. The standard red shell hue range is narrower and the learned red saturation, size, and shape are checked; a new component must show independent motion before it can inherit a lost lock. A stationary already-locked controller remains valid. Red acquisition requires two coherent visible displacements even while ZR is held. A lost profile is not silently replaced by an unrelated color patch. The **Find red Joy-Con again** button clears only the right-hand identity and starts motion-based red reacquisition without restarting the camera or recalibrating blue. This remains local computer vision, not recognition of a unique controller serial number; visually identical moving objects and major camera motion can still be ambiguous. All tests use small simulated controller movements and camera frames; physical Joy-Con testing is still needed.

### AprilTag controller tracking (v17)

AprilTag is now the default tracking method on the game, phone, practice room and camera diagnostic pages; select **Joy-Con colors** to fall back to the previous tracker. The printable sheet at `joy-tags.html` contains two official AprilTag tag16h5 patterns (ID 0 left, ID 1 right), with the required white quiet zone. Print at actual size: full marker 28 mm, black border square 21 mm. Keep one copy of each ID in view and keep the tag flat. The official patterns are from [AprilRobotics/apriltag-imgs](https://github.com/AprilRobotics/apriltag-imgs/tree/master/tag16h5).

A dependency-free local browser scanner uses dark connected components, quadrilateral geometry, a projective grid and exact decoding of the two expected tags at four rotations. Global and local thresholds support varied lighting. It processes 640×480 frames, ideally in the existing worker; a 1280×960 camera stream is requested when available. Valid IDs establish each hand immediately without color or motion calibration. Duplicate, clipped and invalid patterns are rejected, and missing tags hold the visual pose without generating virtual travel. The existing Bluetooth trigger mappings, virtual movement and optional color tracker are preserved. The marker corners also give relative roll (visual wrist twist) and perspective-adjusted apparent size; absolute depth is approximate because camera intrinsics and mounting geometry are not calibrated. This is a focused two-ID JavaScript detector, not the complete native AprilTag 3 implementation. Fast motion blur, steep viewing angles and small or fully occluded tags may still cause misses. Printable marker recognition has been verified on simulated camera frames; testing with the actual iPad and paper tags is still needed.

### Low-latency AprilTag and controller movement (v18)

The same printed AprilTags work without reprinting. Camera processing now follows presented video frames where supported, with an independent watchdog for stalled callbacks. A busy scan worker skips new canvas readbacks and processes only the newest available image once free; the marker image buffer is transferred without an extra copy in AprilTag mode. The requested capture rate is up to 60 FPS where the selected camera supports it. The full-frame detector uses horizontal spans for connected-component extraction and precomputes adaptive-threshold bounds; it still checks exact tag IDs, white margins, perspective, and duplicate IDs. The diagnostics now report sampled frames, accepted tracking FPS and average scan latency.

The physics uses measured AprilTag centroids instead of smoothed avatar wrists, and snapshots Bluetooth trigger state at capture time. Short downward pushes have lower recognition thresholds, recover after smaller lifts, and scale virtual momentum with measured displacement and speed. Rotation-dependent apparent size no longer reverses a confirmed floor stroke; nearby ordinary walls do not swallow a downward floor gesture. Brief interior tag dropout may be bridged only by two close, independently decoded observations while the same trigger remains held; motion stops during loss, and longer or edge occlusions require a new baseline. The avatar visual path has faster smoothing, remains separate from locomotion, and the HUD displays the recognized push count.

Synthetic 640×480 two-tag benchmarks showed approximately 40–45% lower scanner processing time on the development machine. Automated tests cover small gestures, delayed 10 FPS inputs in the main station, both hands, jitter rejection, trigger gating and loss/reacquisition. Actual iPad tracking rate depends on camera, lighting, tag size, browser and GPU load. Keep the screen visible and use small seated motions; no physical jumping, reaching toward the floor or actual wall contact is required.

### Two-stage floor-push controls (v19)

The original movement practice room and the Relay Station now default to a two-stage Joy-Con button input: press or hold either ZL or ZR to prepare **both** virtual arms out in front, then press L or R to choose the pushing palm. Pressing both shoulder buttons together combines one capped push. A brief tap of a preparation trigger leaves the hands ready for up to 2.5 seconds, while holding it allows repeated pushes. There is no movement from the prepare trigger alone or an unprepared shoulder button. A single additional explicit press may be buffered during a push's recovery. Bluetooth controller movement in this mode does not depend on camera recognition or printed tags; the camera still controls the free-hand poses when available. Known paired or standard individual Joy-Con mappings are used for L/R, not guessed raw controller indices.

The Push controls selector also includes **Opposite ZL / ZR trigger** (prepare with one, press the opposite trigger to push) and **Camera-tracked push** (hold either mapped trigger to prepare both arms, then make a small measured downward controller motion). The camera gesture mode retains the v18 timestamped movement and marked climbing contacts; keyboard and touch controls are unchanged.

The virtual arm animation prepares with natural elbow flexion, descends to a reachable world-fixed wrist target, and applies momentum when the palm reaches that surface. The floor wrist is at 58 mm above the virtual floor to account for the actual palm thickness; fingers flatten and lower against the floor, the palm rotates to the surface, and a small contact shadow marks the contact. Physics updates preserve the planted world point, release if the arm becomes unreachable, then recover toward the prepared position. No physical contact with the ground is needed. These are procedural avatar animations, not captured finger joint positions. Tests exercise button and trigger edges, both palms, floor timing, queued explicit presses, disconnects, menu/turn pauses, and camera-free station locomotion. The actual iPad controller mapping and display are still to be tested.

### Dedicated dual-palm controls (v20)

The active game and movement practice room now have one simple Joy-Con movement mapping: **ZR raises both hands; ZL presses both hands against the virtual floor and launches a single two-palm push**. A tap of ZR keeps both arms prepared until ZL is pressed, with no preparation timeout; holding ZR permits repeated pushes with each new ZL press. ZL alone does not raise the arms or move the player. L/R shoulder buttons and the older opposite-trigger and camera-stroke choices have been removed from the active movement UI, while the camera continues to track free-arm poses. The virtual palm contact, recovery, collision, momentum and natural hand animation from v19 remain intact. Tests cover the exact ZR/ZL sequence, both simultaneous palm contacts, a delayed ZL press after a ZR tap, and successive pushes without camera input.

### Yellow-room sandbox, cadence, climbing and object grips (v21)

The active index.html, phone.html and movement-practice entry now open the same original single yellow room. Ten movable geometric props (balls, cubes and cylinders) replace the expedition layout. The previous Relay Station remains available separately at relay-station.html rather than being deleted.

- **ZR:** prepare both virtual arms. **ZL:** two-palm propulsion. Faster deliberate ZL press edges build up to a bounded 1.85× impulse and shorten the recovery animation; the virtual horizontal speed is capped at 13 m/s. One press still cannot cause endless travel.
- **R/L:** right/left virtual wall grip. Near any facing perimeter wall, alternating the shoulder buttons automatically raises the corresponding virtual hand, sets a fixed world-space grip, and pulls the avatar upward. The prior grip is released when the next grip is acquired. Releasing both long enough returns the avatar to the floor; the ceiling limits ascent. No real climbing or jumping is needed.
- **Hold X / hold D-pad down:** right/left object grip, respectively. A nearby reachable prop is carried while the corresponding button remains held; releasing the button drops it. Virtual objects have gravity, simple bounces, room bounds and independent ownership. Palm floor or wall contact releases any occupied object. The known paired and standard individual Joy-Con layouts provide these button indices; unmapped raw layouts are not guessed.
- **Level turning:** device motion defaults to calibrated horizontal yaw without introducing pitch from the display angle. Recenter works at any comfortable seated device position; manual drag can still look up/down. Unchecking level turning restores tilt-based viewing.
- On-screen and keyboard fallback actions remain available. Reach/pull, finger animation and object physics are procedural and local; actual iPad sensor behaviour and controller mapping still need hardware testing.


### v22 — live wrist tracking, downward viewing, quicker climbs

The level camera option now sets a neutral horizon when calibrated or recentered, rather than locking pitch. Device tilt and drag can look down, and touch Look ↑/↓ buttons provide a fallback. Free arms use body-relative tracked controller coordinates, allowing intentional crossings, actual shorter reaches, and more responsive AprilTag samples. Turning the view no longer cancels intentional button movement. ZR still prepares ZL propulsion, but does not freeze live hand visuals while idle. Wall grips and contact animations remain world-anchored. R/L climbing uses .075 s reach, .115 s pull, and up to .76 m rise per alternating grip. One camera estimates controller depth and elbow pose; it cannot measure hidden joints.


### v23 — anatomical arm reach and easier pickups

A local MediaPipe Pose Landmarker Lite model tracks anatomical shoulders, elbows and wrists alongside independent AprilTag IDs. Measured joint directions determine the length of the virtual shoulder-to-wrist chord and its elbow pole; recent matching markers refine the wrist direction. Both arms are processed separately; invalid, mismatched and stale observations fall back to the controller-only rig. Pose tracking is visual-only: button-controlled virtual movement and fixed contact anchors remain unchanged. In setup, AI arm tracking reports when both arms are visible. The model uses a latest-frame worker, with throttled local browser compatibility fallback; persistent slow inference falls back to markers. No camera frames are uploaded. Pickup buttons can be mapped manually once for raw Joy-Con layouts, nearby virtual objects glow when reachable, and hold-to-grab / release-to-drop remains intact.


### v24 — synchronized low-latency arm tracking

Pose AI now samples on actual new video frames independently of rendering (one latest frame at a time, minimum 33 ms when inference permits). The most closely timestamped marker is matched to the AI exposure, then newer controller displacement is applied immediately instead of forcing the hand back into the older pose. Visible shoulder/elbow image direction constrains noisy metric AI estimates; a matching tag can supply an occluded wrist endpoint. A single adaptive direction-and-reach filter replaces the cascaded pose blend; upper and lower arm lengths remain fixed and extreme flexion/torso intersections are constrained. A known marker continues with its last calibrated wrist reference when AI briefly loses the elbow. Both sources lost holds the last visual pose, without moving the avatar. Virtual pushes and climbing retain world anchors and start from the visible pose. The hand preview now displays actual observed arm joints when available. Palm orientation avoids changing bend frames abruptly near vertical. The main-thread compatibility model remains throttled. Actual latency depends on the camera and hardware.

### v33 — Yellow Halls exploration sandbox

Main entry now restores the original camera-free Joy-Con arm-powered movement on a new original 105 × 105 m liminal maze. The preserved factory is at sector-zero.html; previous yellow test room and escape game are still available separately. OVERDRIVE is unchanged.

- 625 connected 4.2 m cells, randomized turns, long halls, a large arrival gallery, several other open galleries, columns and lintelled passages. Yellow woven wallpaper, carpet, acoustic ceiling grid, fluorescent fixtures, and baked light pools use generated textures and chunked geometry; no reference game level or character assets are copied.
- Original ZR preparation / ZL push cadence, sensitivity, movement acceleration, grip mappings and local device-orientation view. The map supplies wall collision and interior climbing anchors; ceiling clearance caps climb height. Loose objects also collide with internal walls.
- The new visual arm solver preserves segment lengths, selects a continuous natural elbow plane, eases off fixed contact anchors, and retains a relaxed hand pose. It does not replace the controller motion or momentum physics.
- Use the existing fullscreen and avatar inspector. Optional touch inputs and an orientation recenter button work without a camera. This is a single-level free exploration map with no combat or mandatory tasks.

### v34 — Wide Yellow Halls

Replaces the dense single-floor layout with two original 116 × 116 m floors, each with three wide cross-corridors, large linked galleries, open office and lounge rooms, and 5–9 m passages. Two 4.6 m wide stairways connect the levels; move through them using the existing controls. The upper floor has actual stair openings and rails, not a teleport. The camera and procedural palms follow the stair surface, with visual treads over a smooth virtual climbing slope.

333 solid furniture pieces (desks, chairs, couches, cabinets, carts, shelves, tables and more) are placed in room clusters, leaving the main corridors free. Furniture is stationary; twenty small sandbox props remain movable, ten initially per floor. Carried props can travel upstairs, and props released on stairs settle at a landing. The room appearance uses original wallpaper, carpet and ceiling materials. Existing Joy-Con movement, device look, wall climbing and arm animation are retained; no new objectives or combat.

Automated tests check both floor layouts, connected rooms and landings, ascending and descending each staircase, furniture collision, and existing movement physics on stairs.

### v35 — Separate palm pushes and jump

The main two-floor Yellow Halls now uses **ZL = left palm push, ZR = right palm push, B = jump**. Both triggers may be pressed together or alternated without a preparation gesture. Each explicit press starts the selected palm animation and contact-driven momentum; rapid deliberate taps feed a short bounded buffer, and an isolated push travels about 12% farther than v34 at the same strength. The inactive arm keeps its independent stick pose. No movement repeats simply because a trigger remains held. B jumps up to about 0.76 m, keeping horizontal momentum without doubling in midair; a B tap during a small movement hop is briefly buffered until landing. Space and the touch Jump button also jump. R/L wall climbing, X/up toggle grip, orientation and two-floor map are unchanged.

Automatic B mapping uses the physical B slot 1 on the recognized Apple paired Joy-Con Extended Gamepad and button 0 on standard controllers; custom raw layouts can use Map B. Previously mapped ZL/ZR bindings are preserved. Legacy room entries retain their original dual preparation scheme.

### v36 — Two-palm boost and tall halls

Press **ZL + ZR together** for a more powerful combined virtual push. Trigger edges that overlap within 75 ms merge into one action with both palms planting; holding both does not repeat the launch. The boost raises the forward target speed by up to 1.8× and slightly lengthens the virtual propulsion hop, providing substantially more distance while preserving collision and capped momentum. Only a deliberate two-trigger chord receives the boost; separate left/right pushes keep v35 tuning. B remains the dedicated jump.

Both Backrooms floors now have 5.5 m ceilings (previously 3.42 m) and a 3.76 m avatar climb limit (previously 1.68 m). The floor separation increases to 5.88 m; stair treads, rails, openings, tall doorway lintels, ceiling lights and wall surfaces follow the updated geometry. The horizontal floor plan and furniture are unchanged. Tests verify the synchronized and staggered chord, bounded speed and single-press behavior, continuous stair traversal and climbing to the higher limit on both floors.

### v37 — Atmosphere and articulated arms

The two-floor Yellow Halls retain v36 collision, stair and wall height, ZL/ZR single pushes, combined power push, B jump and L/R climbing. The new visual-only arm layer uses a fuller continuous shoulder/upper-arm/elbow/forearm silhouette, more detailed palms and fingers, curved contact approaches, articulated wrist orientation, gentle recovery arcs and relaxed idle poses. The contact-driven motion targets and velocity simulation are unchanged. The arms are original procedural geometry, not captured real-world limbs.

Both floors now have stronger baked fluorescent light pools, darker wallpaper edges, selected dim areas, three reused local lights and instanced soft contact shadows under stationary furniture. A small subset of tubes gently dims and recovers at independently timed intervals; the Flickering lights setting disables these changes and defaults off when the device requests reduced motion. No rapid whole-screen flashes are used.

Enable sound starts an optional original Web Audio room tone: quiet ventilation, electrical hum and occasional soft mechanical creaks with distance-dependent mixing. It is silent until enabled, muted while paused or hidden, and may be muted at any time. No music, creature audio, AI enemies or new objectives are added.

The main Backrooms no longer instantiates its movable pickup props, and the pickup controls are removed from the main page. Furnished rooms and their solid collisions remain; the archived small practice room still has its original objects. The existing orientation/recenter controls are retained.

### v38 — Imported player and roaming Grinner

The supplied skinned player GLB now replaces the procedural first-person arms when loaded. Its original Idle, Walk and Run clips drive the animation mixer, while the existing controller-driven two-joint arm solution retargets each shoulder, elbow and wrist without changing movement physics. Only arm-influenced triangles render during gameplay (so the model's head does not obscure the camera). Inspect avatar shows the full original mesh and lets you preview all seven supplied clips, including the Look Around and Talk variants; the talk clips are silent.

A Grinner uses the supplied skinned mesh and Idle, Walk and Run clips with a neutral matte material. It patrols the furnished halls, detects nearby/visible movement, follows the last known location, navigates around walls and furniture using A* and uses the two physical stairways. Capture freezes play and displays a retry overlay; no graphic attack animation is used. Disable Monster to explore. Reset position also resets the hunter. When a model cannot load, the existing procedural player remains available and the hunter does not become an invisible obstacle.

The binary GLBs are compressed for browsers with gzip DecompressionStream; both use the pinned existing Three.js release. Models load independently while the map starts. No changes to the V36 movement controls, map, audio or flicker settings. See assets/models/CREDITS.md for supplied model attribution and edits.

### v39 — Closed first-person shoulders and Grinner colors

The player keeps the exact imported arms and fingers, but first-person geometry is now sliced at each upper arm, reweighted away from the torso, and sealed with a rounded shoulder cap. Front-face-only lighting prevents rendering interior backfaces. The full original mesh is still used in Inspect avatar. Existing solved wrist targets, controls, and physics are unchanged.

Grinner's original mesh and locomotion clips now use a new warm russet-brown fur palette, pale intact facial mask, dark hand/face accents and a subtle procedural surface grain, replacing V38's neutral material. The AI, map and capture behavior are unchanged.

### v40 — Source-textured Grinner

Replaces the V39 invented vertex-color material with the supplied Grinner's actual UV-mapped albedo layout, retaining its source gray-blue fur, face shading and texture detail. Red-painted areas and hands receive non-graphic fur coloring and the eye markings follow the supplied eye-joint positions. The source triangle geometry, UVs, skin bind matrices, Idle/Walk/Run data and AI remain unchanged; the new albedo is embedded and compressed for fast loading. Player arms and controls remain as in V39.

### v41 — Agile Grinner pursuit and airborne wall grips

The hunter now patrols at 3.15 m/s, searches at 6.1 m/s and chases at up to 9.25 m/s, using a brief 10.2 m/s predictive interception pace when the player's observed movement supports it. Acceleration, faster turn response, continuous waypoint traversal, longer memory and actual shortest-path stair/doorway routing improve pursuit across corners. The hunter can execute validated leaps and vaults over low furniture; walls, lintels and stair shafts remain solid. It climbs toward an elevated player using a usable wall approach, moves vertically up to 3.12 m and releases/drops when the target leaves. Its existing Run animation and procedural arm reach are layered during wall climbing; no new supplied climb/jump clips were present.

The Yellow Halls player's B jump now rises approximately 2.15 m (previously 0.76 m). Hold L or R while airborne to catch a reachable wall, including when the initial press was too far away. Holding a grip keeps the avatar supported, and alternating L/R still climbs. B takes priority over a simultaneous new shoulder press to begin the jump. ZL/ZR push strength, rhythm, player model, Grinner texture and all map geometry are unchanged. These are virtual controls; no real jumping or climbing is required.

### v42 — Faster palm pushes, priority jump and controller retry

ZL/ZR retain independent left/right pushes and a two-palm chord receives a larger boost. At default sensitivity, an isolated single push travels approximately 1.85 m rather than 1.11 m and an isolated simultaneous push travels 4.61 m rather than 2.69 m in an unobstructed corridor; measured peak speed is about 45% higher. Rapid alternating presses still build bounded momentum. The keyboard/touch movement assist also has a stronger impulse.

B immediately cancels pending palm pushes, current propulsion, horizontal momentum, and wall grips before launching a jump from the player's current elevation. An explicit midair jump cannot be repeated until landing or securing a wall grip. Release and press a held shoulder again to regrip after jumping off a wall; a new shoulder grip remains available in flight. A new physical A press on the capture screen resets the existing run, including player position and Grinner. Held buttons, controller reconnects, and mapping mode cannot trigger an unintended restart. Map A and Map B remain available for unfamiliar controller layouts. Map, models, and pursuit AI are unchanged.

### v43 — Radius-based stalking and chase

Grinner walks toward your current position at 2.35 m/s from outside its 14 m detection radius, following collision-safe corridors and stairs. Within the radius on the same floor or shared stair it enters the existing sprint/shortcut pursuit at up to 9.25–10.2 m/s. Leaving the radius immediately caps ground movement at walking speed, clears chase prediction, stops new leap attempts, and releases active wall climbs; a leap already in flight completes its collision-validated arc. No persistent fast search or running across distant floors. Existing models, animations, controls, and map remain unchanged.

### v44 — Forward jump and perception-based Grinner

B still interrupts queued palm pushes and active wall grips, but it now replaces old horizontal momentum with a 6.8 m/s launch in the current horizontal view direction. A typical unobstructed floor-to-floor jump travels about 4.72 m and rises about 2.15 m; collision can shorten the distance. Holding B does not repeat a jump, and L/R can still catch virtual walls during flight.

Grinner's 14 m detection radius is now a sight range rather than an automatic player-position feed. It uses a 150-degree field of view, short close-range awareness, eye-height ray checks against walls, tall furniture and lintels, and the existing same-floor/stair visibility constraints. It runs only on a confirmed sighting. When sight is lost, it walks toward the last confirmed location, checks up to four nearby directions, and pauses to scan each area before returning to a slower patrol. A strong footstep outside the sight radius can prompt one approximate 5 m-region investigation within up to 24 m, not continuous exact tracking. Reacquiring sight interrupts any search. The existing motion clips, chase speed, validated vaults, climbing and map are retained.

### v45 — Compact imported Backrooms

The main game and Backrooms entry now use the supplied Backrooms model directly rather than the previous procedural two-floor world. The model is scaled to roughly 60 × 53 m horizontally, retaining its furnished spaces, wallpaper, ceiling fixtures and lower section. Its ceiling heights are scaled slightly upward to accommodate the established virtual jumping and climbing. The original baked surface shading is retained; selected lamps provide local light for the actors. The geometry is batched into 11 materials and the ten embedded textures are preserved, with large images downsampled for mobile loading. The compressed map is approximately 4 MB.

A baked collision and elevation field follows the imported walls, furnishings, floor levels and stairs. Player movement, hands, wall grips, ceiling clearance and Grinner's sight and navigation use that field. The existing Joy-Con controls, player model, forward jump, push boosts and perception-based pursuit are retained. All ten imported patrol landmarks are connected, including the lower room. If the map cannot be loaded, the old procedural halls remain available as a fallback.

See [map notes](assets/maps/CREDITS.md). Run `node --test tests/*.test.mjs` for collision, traversal, navigation and existing gameplay regression checks.

### v46 — Wider imported halls

The same supplied map is now 1.5× larger horizontally (approximately 89 × 79 m), with ceiling height and other vertical geometry increased by about 18%. Furniture, wall details, original textures and baked lighting retain their relative positions. The map reuses the existing compressed model and applies a render transform aligned to freshly baked collision and navigation data. The player's collision radius decreases from 0.30 m to 0.24 m, while the hunter retains its previous radius. The map's collision surface remains at 0.16 m resolution. All ten patrol locations, the lower area, virtual wall grips and the forward jump remain supported; controls and movement speed are unchanged.

### v47 — Clearer corridors and higher jump

The imported map retains its 89 × 79 m footprint and existing controls. The dedicated forward jump height increases from 2.15 m to 2.50 m (about 16%), subject to the existing solid ceiling and wall-climb limit. The horizontal launch speed remains unchanged.

54 selected decorative furniture meshes are removed from the visible batches and the collision raster, including the large central pile, a full middle office desk/chair row, repeated lower-room chairs, and loose corridor/ramp obstacles. Remaining furniture, walls, wallpaper, lamps, stairs, doors and original textures are retained. Removing the furniture clears about 70 m² of occupied collision footprint; the smaller motion-clearance radius from V46 remains. The original cached compressed map is reused, with the omitted triangles filtered at load time. Hunter navigation and sight use the updated collision field.

### v48 — Lower classroom spawn and jumpable ledges

Restores the full original furnished map and matching collision field. The player now starts facing the desks in the lower classroom at elevation -9.85 m. The first-person rig, shoulder/reach geometry, eye height and collision capsule are uniformly reduced to 80% (radius 0.19 m); the hunter size and controls are unchanged. Player collision checks actual vertical obstacle intervals and solid obstacle tops, so a forward B jump can pass above a low ledge, land on it, or fall down from it. Full-height walls and ceilings remain solid. The hunter retains its previous planar pathfinding. Regression tests cover an actual 2.16 m ledge, standing on it, the classroom exit route and restored furniture.

### v49 — Lower legless stance and larger traversal features

The player now uses a 0.60× canonical avatar scale (0.852 m eye height, 0.15 m collision radius), down from the V48 0.80× scale. The rig and hand reach follow the new scale; the hunter, original furniture, controls and jump tuning are unchanged. The step-ladder's horizontal dimensions increase by 65% and its height by 10%; it is shifted about 2.3 m into the adjacent open space to keep it separate from the furniture pile. Its old solid box is removed and replaced with collision spans from the actual enlarged ladder triangles, allowing the player to pass through the opening and grab reachable rungs. Both classroom stair flights are widened by 38% toward the lower room, with matching walkable heights. All original mesh textures and other furniture ranges remain unchanged.

### v50 — Reliable incline pushes, two-hand boost and wider passages

Ordinary ZL/ZR strokes now project their palms onto the actual ramp or stair tread and retain the floor anchor's absolute height as the local floor reference changes. Short, non-jump bounds follow gentle walkable elevation changes instead of repeatedly hitting an uphill collision plane. Dedicated B jumps, ledge collision and wall grips retain their independent behavior. The imported-map profile caps ordinary single-hand movement at 5.6 m/s and gives a simultaneous two-hand push a separate 14.5 m/s cap and 2.6× target multiplier. The exact launch speed depends on cadence and current momentum.

The source layout is widened 25% on both horizontal axes (approximately 112 × 99 m); vertical scale and avatar size remain unchanged. This physically widens the hallways and door openings while keeping the original layout. The 134 ordinary furniture meshes retain their own original width/depth through per-object compensation and updated collision footprints, while their positions spread with the halls. The map, ladder and staircase transforms, spawn, light coordinates, pathfinding and collision raster all use aligned coordinates. Tests simulate repeated Joy-Con input all the way up both stair flights and up/down the long ramp, compare single and paired pushes, test an actual widened corridor aperture, and verify furniture dimensions and hunter navigation.
