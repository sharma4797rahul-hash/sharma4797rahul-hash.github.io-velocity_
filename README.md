# VELOCITY — MOTOR CO.

Cinematic, scroll-driven Three.js film: a Porsche 911 GT3 RS (your own GLB) on a continuous 3D stunt circuit
with an elevated ascent, vertical 360° loop, corkscrew, banked sweepers, an S-section and a descent.

## Structure
```
velocity/
├── index.html
├── style.css
├── script.js
├── assets/porsche-911-gt3-rs_2023.glb   <- loaded from ./assets/porsche-911-gt3-rs_2023.glb
└── README.md
```

## Run locally
GLB loading needs http(s), not `file://`:
```
cd velocity
python3 -m http.server 8000     # then open http://localhost:8000
```
Three.js r165 is loaded from jsDelivr via an import map (needs internet; no build step, no backend).

## Deploy on GitHub Pages
Push the folder contents to a repo, Settings → Pages → Deploy from branch → `main` / root.
All asset paths are relative. (The GLB is ~14 MB, under GitHub's 100 MB file limit.)

## How the car is handled
- `GLTFLoader` loads only `./assets/porsche-911-gt3-rs_2023.glb`. No placeholder car exists in the code; if loading fails a
  clear error screen is shown instead.
- Orientation/scale are computed from the model's four `Tire*` nodes: longitudinal axis from their spread, front = the smaller
  tyre pair (the GT3 RS has larger rear tyres), scale so the wheelbase equals 2.457 m, wheels placed on the road surface.
  Details are logged to the browser console (`[VELOCITY] Porsche GLB loaded …`).
- The circuit is one closed Catmull-Rom curve sampled every ~1 m. Frames use rotation-minimising transport (so the car turns
  upside down in the loop together with the road), closure correction, automatic banking, and a 360° roll in the corkscrew.

## Controls
Scroll drives the journey (car, camera, chapter text). Mouse gives parallax. "Motion" toggles parallax. "Return to start"
scrolls back to the top (the finish line is the start line).

## Mobile / performance
Pixel ratio capped (1.5 on phones) and lowered automatically if frames run slow, 1024 px shadow maps on mobile, MSAA off on
low-end devices.

## Tuning
In `script.js`: track control points (`add(...)`), loop radius `R`, `KEYS` (scroll→track position), `SK` (camera shots),
`sideOf` (which half the text sits in — the 3D view is shifted into the opposite half so text never covers the car).

## Credits
Model: "Porsche 911 GT3 RS 2023" by CESART1, CC-BY-4.0 — https://sketchfab.com/3d-models/porsche-911-gt3-rs-2023-7a09f8fbb79b43a69b494fe6c9734c3d
Not affiliated with Porsche AG. VELOCITY MOTOR CO. is a fictional brand.
