# OVERDRIVE — Industrial Circuit (v0.1)

Original, browser-based closed-circuit freestyle driving prototype. No connection to the factory game at the root of this repo. Open the `/overdrive/` route on GitHub Pages over HTTPS. Three.js r160 loads from jsDelivr as in the existing project.

Controls: left stick steer; ZR throttle; ZL brake/reverse; L handbrake; R nitro; A horn; B recenter; X camera; Y reset; d-pad up lights, down engine, left/right indicators; + pause. Optional manual gears: right stick up/down. Paired Apple Joy-Con face buttons use the user's previously tested layout; settings let you map other raw layouts. Keyboard and touch alternatives are provided.

The Start screen can request motion permission through the browser. The relative yaw and pitch come from DeviceOrientation, not the camera, and are independent of car steering. Recenter sets the current physical pose as forward. Device support/permission is browser-specific; a missing or denied sensor falls back to drag look. Use the handheld screen while seated. No movement camera or headset is required.

Physics use a 120Hz fixed simulation step with acceleration, brake/reverse, lateral grip, handbrake, nitro, restricted speed, collision, ramps and airtime. The visual ramp surfaces match the simulation. The arena is closed, with no public-road traffic. Drift and airtime score are optional. The center rear mirror renders the scene at reduced frequency (can be disabled in settings). The car and track are original procedural meshes. Engine and horn sound are synthesized effects, not music.

First build includes one vehicle, one circuit and daytime lighting. Future versions could add more cars, customization, weather and additional environments.

Core regression test: `node --test drive-core.test.mjs`.
