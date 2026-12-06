# black-hole

A real-time black hole in the browser: one self-contained `index.html`, WebGPU only, no engine and no asset files. Everything is procedural.

Open `index.html` in Safari 26+ or Chrome 113+.

## What it shows

- A spinning (Kerr) black hole, spin 0.9 by default. Each pixel's light path is integrated through the curved spacetime, so the flattened shadow, the lensed far side of the disk and the distorted sky come from the geometry.
- A thin accretion disk with the relativistic (Page–Thorne) emission profile, Doppler beaming and gravitational red/blue shift.
- Jets along the spin axis, and a lensed sky of stars, a galaxy band with dust lanes, and galaxies.

See [Accuracy](#accuracy) for what is and is not physical, the numerical checks, and references.

## Options

| URL | Effect |
|---|---|
| `?spin=0.5` | Spin from 0 to 0.9 |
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

`tools/verify.mjs` runs the numerical checks described under Accuracy. `tools/server.mjs`, `tools/shoot.sh` and `tools/critic.sh` are a render harness that drives Safari and saves frames to `/private/tmp/bh-out`.

## Accuracy

What is computed from the physics:

- **Light paths.** Photon motion in the Kerr metric, in Cartesian Kerr-Schild coordinates [2], integrated per pixel with a fourth-order Runge-Kutta step.
- **Horizon, innermost stable orbit, gas orbital speed.** Closed forms from [3].
- **Disk brightness.** The relativistic thin-disk flux of Page & Thorne [7], written out as in [14].
- **Red/blue shift.** Exact for gas on circular orbits, using the photon's conserved angular momentum; brightness scales as the fourth power of the shift.
- **Camera.** An observer hovering at rest, with an orthonormal frame built in the curved space at the camera.

What is not: the disk's temperature scale (shifted down so colour is visible; a real disk this close is far hotter), its streak texture and inward drift, the jet's brightness and structure, and the sky. The camera's own motion does not distort the view, only the first two images of the disk are traced, and light bending is cut off beyond 40 r_s.

The second image of the disk is the thin bright ring hugging the shadow. The shadow's edge is located exactly for every pixel from the light path's conserved angular momentum and Carter constant (the path's radial potential has a double root there [4]), and within 4 pixels of it the ring is integrated across the pixel instead of point-sampled, so it stays a continuous line however thin it gets.

### Checks

`node tools/verify.mjs` runs three tests on a line-for-line JavaScript port of the shader's equations and step rule. It tests the mathematics and the step scheme, not the GPU code itself. Results (r_s = 1):

| Test | Result |
|---|---|
| Shadow outline against Bardeen's analytic curve [4], observer at 2000 r_s, spins 0.5, 0.7, 0.9 | Worst error 0.03 r_s (the shadow is about 5 r_s across); mean under 0.004 r_s |
| Same, spin 0.2 | Worst error 0.07 r_s |
| Same, spin 0.95 | Fails (worst error 0.9 r_s), which is why spin is limited to 0.9 |
| Conserved quantities along 425 rays from the opening view, outside the disk's inner edge | Worst drift 1.6% in angular momentum, 0.5% in Carter's constant; energy constraint within 0.08. Same in 32-bit and 64-bit, so the error is from step size |
| Zero spin against the Schwarzschild orbit equation [13], camera at 28.8 r_s | Sky direction off by 0.002° to 0.12° (a pixel is about 0.02° at 3456x2234); 0.0002° to 0.04° with steps 20 times finer |
| Zero-spin shadow radius | 2.5992 r_s; exact value 2.5981 |

### References

Bibliographic details were checked against Crossref, arXiv, INSPIRE and Open Library. Formulas were checked against later papers that reproduce them, as noted, not against the original scans.

1. R. P. Kerr (1963). "Gravitational Field of a Spinning Mass as an Example of Algebraically Special Metrics". *Physical Review Letters* 11, 237–238. https://doi.org/10.1103/PhysRevLett.11.237
2. M. Visser (2007). "The Kerr spacetime: A brief introduction". arXiv:0706.0622. https://arxiv.org/abs/0706.0622 — the Cartesian Kerr-Schild form of the metric.
3. J. M. Bardeen, W. H. Press, S. A. Teukolsky (1972). "Rotating Black Holes: Locally Nonrotating Frames, Energy Extraction, and Scalar Synchrotron Radiation". *The Astrophysical Journal* 178, 347–370. https://doi.org/10.1086/151796 — innermost stable orbit, photon orbits, orbital frequency. Formulas taken as reproduced in Abramowicz & Fragile (2013), arXiv:1104.5499.
4. J. M. Bardeen (1973). "Timelike and null geodesics in the Kerr metric". In C. DeWitt & B. S. DeWitt (eds.), *Black Holes (Les Astres Occlus)*, Gordon and Breach, p. 215. https://inspirehep.net/literature/1361769 — the shadow's outline. Formula taken as given in Perlick & Tsupko (2022), *Physics Reports* 947, 1, arXiv:2105.07101, which notes a misprint in the original.
5. N. I. Shakura, R. A. Sunyaev (1973). "Black holes in binary systems. Observational appearance". *Astronomy and Astrophysics* 24, 337–355. https://ui.adsabs.harvard.edu/abs/1973A&A....24..337S
6. I. D. Novikov, K. S. Thorne (1973). "Astrophysics of Black Holes". In *Black Holes (Les Astres Occlus)*, Gordon and Breach, pp. 343–450.
7. D. N. Page, K. S. Thorne (1974). "Disk-Accretion onto a Black Hole. Time-Averaged Structure of Accretion Disk". *The Astrophysical Journal* 191, 499–506. https://doi.org/10.1086/152990
8. J.-P. Luminet (1979). "Image of a spherical black hole with thin accretion disk". *Astronomy and Astrophysics* 75, 228–235. https://ui.adsabs.harvard.edu/abs/1979A&A....75..228L
9. O. James, E. von Tunzelmann, P. Franklin, K. S. Thorne (2015). "Gravitational lensing by spinning black holes in astrophysics, and in the movie Interstellar". *Classical and Quantum Gravity* 32, 065001. https://doi.org/10.1088/0264-9381/32/6/065001
10. S. E. Gralla, D. E. Holz, R. M. Wald (2019). "Black hole shadows, photon rings, and lensing rings". *Physical Review D* 100, 024018. https://doi.org/10.1103/PhysRevD.100.024018
11. E. Bruneton (2020). "Real-time High-Quality Rendering of Non-Rotating Black Holes". arXiv:2010.08735. https://arxiv.org/abs/2010.08735 — the lookup-table approach behind `?fast`.
12. S. Chandrasekhar (1983). *The Mathematical Theory of Black Holes*. Clarendon Press, Oxford.
13. C. G. Darwin (1959). "The gravity field of a particle". *Proceedings of the Royal Society A* 249, 180–194. https://doi.org/10.1098/rspa.1959.0015 — photon orbits around a non-rotating hole.
14. L.-X. Li (2002). "A Toy Model for the Magnetic Connection between a Black Hole and a Disk". *Physical Review D* 65, 084047, appendix A. https://arxiv.org/abs/astro-ph/0202361 — writes out the Page & Thorne flux function used here.

## Status

Work in progress. Measured on an M4 Pro at 3456×2234 in Safari: at full resolution the spinning version needs 12 to 22 ms of GPU time a frame depending on the view (most when close to the disk), against 16.7 ms for 60 frames a second. The page measures the GPU's time and draws at the largest size that fits: 85% in the opening view (GPU 12.2 ms average, 15.9 ms 99th percentile; frame time 13.4 ms average, 17 ms 99th percentile, 33 ms max), full size from above, about 80% close in. It has not been timed on other hardware. Known visual issues: moiré in the disk streaks at some angles, and artifacts at the jet base.
