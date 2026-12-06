# black-hole

A real-time black hole in the browser: one self-contained `index.html`, WebGPU only, no engine and no asset files. Everything is procedural.

Open `index.html` in Safari 26+ or Chrome 113+.

## What it shows

- A spinning (Kerr) black hole, spin 0.9 by default. Each pixel's light path is integrated through the curved spacetime, so the flattened shadow, the lensed far side of the disk and the distorted sky come from the geometry.
- A thin accretion disk with the standard emission profile, Doppler beaming and gravitational red/blue shift.
- Jets along the spin axis, and a lensed sky of stars, a galaxy band with dust lanes, and galaxies.

Not physical: the disk's temperature scale (remapped into visible colours), its streak texture, the jet's brightness and structure, and the sky itself. The camera is treated as hovering at rest; only the first two images of the disk are traced.

## Options

| URL | Effect |
|---|---|
| `?spin=0.5` | Spin from 0 to 0.998 |
| `?palette=warm` | Warm disk colours: white through orange to deep red at the rim. Not physical; the default keeps the true slow white-to-pale-orange change. `C` toggles it live |
| `?fast` | Non-rotating version using a per-frame lookup table (the 120 Hz path; phones use it by default) |
| `?perf=1` | On-screen timing report after about 12 seconds |

## Controls

- `W A S D` fly, `E`/`Q` up/down, `Shift` faster
- Drag to orbit the hole, scroll to move closer or further
- Click for mouse look, `Esc` to release
- `1`–`5` viewpoints, `T` tour, `P` pause, `L` labels, `C` disk colours, `H` hide text, `F` fullscreen
- Touch: one finger orbits, pinch zooms

## Building

`src/index.html` is the readable source. `node tools/build.mjs` minifies it into `index.html` (needs network once, for `npx terser`).

`tools/server.mjs`, `tools/shoot.sh` and `tools/critic.sh` are a render harness that drives Safari and saves frames to `/private/tmp/bh-out`.

## Status

Work in progress. Measured on an M4 Pro at 3456×2234 in Safari, the spinning version ran at roughly 68–96 frames a second; it has not been timed on other hardware. Known visual issues: aliasing on the thin photon ring, moiré in the disk streaks at some angles, and artifacts at the jet base.
