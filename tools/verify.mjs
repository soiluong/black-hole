// Numerical checks of the light-path integrator used in src/index.html (the KERR shader).
// `trace` below is a line-for-line port of the shader's `march` to JavaScript, so it tests the equations
// and the step scheme. It does not run the GPU code itself.
//
//   node tools/verify.mjs
//
// Units as in the shader: r_s = 1, so M = 1/2 and the spin parameter is a = a* / 2.
//
// The shader integrates the separated (Carter) form of the Kerr geodesic equations. As an independent
// check, `reference` integrates Hamilton's equations in Cartesian Kerr-Schild coordinates, which share
// nothing with the separated form but the metric, with small steps.

const M = 0.5;
const f32 = Math.fround;

// Hamilton's equations for a photon with p_t = -1 in Kerr-Schild coordinates (same as the shader).
function deriv(x, p, a) {
  const a2 = a * a, z2 = x[2] * x[2];
  const b = x[0] * x[0] + x[1] * x[1] + z2 - a2;
  const Dq = Math.sqrt(b * b + 4 * a2 * z2);
  const r2 = 0.5 * (b + Dq), r = Math.sqrt(r2), S = r2 + a2;
  const l = [(r * x[0] + a * x[1]) / S, (r * x[1] - a * x[0]) / S, x[2] / r];
  const den = r2 * r2 + a2 * z2, f = r2 * r / den;
  const gr = [x[0] * r / Dq, x[1] * r / Dq, x[2] * S / r / Dq];
  const dfr = r2 * (3 * a2 * z2 - r2 * r2) / (den * den);
  const gf = [dfr * gr[0], dfr * gr[1], dfr * gr[2] - 2 * a2 * x[2] * r2 * r / (den * den)];
  const L = 1 + l[0] * p[0] + l[1] * p[1] + l[2] * p[2];
  const c = (p[0] * x[0] + p[1] * x[1]) / S
    - 2 * r * (p[0] * (r * x[0] + a * x[1]) + p[1] * (r * x[1] - a * x[0])) / (S * S) - p[2] * x[2] / r2;
  const gl = [c * gr[0] + (r * p[0] - a * p[1]) / S, c * gr[1] + (a * p[0] + r * p[1]) / S, c * gr[2] + p[2] / r];
  return {
    dx: [p[0] - f * L * l[0], p[1] - f * L * l[1], p[2] - f * L * l[2]],
    dp: [0.5 * gf[0] * L * L + f * L * gl[0], 0.5 * gf[1] * L * L + f * L * gl[1], 0.5 * gf[2] * L * L + f * L * gl[2]],
    r, f, l, L,
  };
}
const add = (u, v, s) => [u[0] + s * v[0], u[1] + s * v[1], u[2] + s * v[2]];
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const norm = (u) => { const n = Math.hypot(...u); return [u[0] / n, u[1] / n, u[2] / n]; };
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const kr = (x, a) => { const b = dot(x, x) - a * a; return Math.sqrt(0.5 * (b + Math.sqrt(b * b + 4 * a * a * x[2] * x[2]))); };

// The conserved quantities: H (must stay 0), L_z, and Carter's constant Q.
function invariants(x, p, a) {
  const d = deriv(x, p, a);
  const H = 0.5 * (-1 + dot(p, p) - d.f * d.L * d.L);
  const Lz = x[0] * p[1] - x[1] * p[0];
  const r = d.r, ct = x[2] / r, st2 = Math.max(1 - ct * ct, 1e-12), st = Math.sqrt(st2);
  const pth = (ct / st) * (x[0] * p[0] + x[1] * p[1]) - r * st * p[2];
  const Q = pth * pth + ct * ct * (-a * a + Lz * Lz / st2);
  return { H, Lz, Q };
}

// Camera frame of an observer hovering at xc (same construction as the page's JavaScript).
function tetrad(xc, a, F, R, U) {
  const d = deriv(xc, [0, 0, 0], a), f = d.f, l = d.l;
  const g = (A, B) => -A[0] * B[0] + A[1] * B[1] + A[2] * B[2] + A[3] * B[3]
    + f * (A[0] + l[0] * A[1] + l[1] * A[2] + l[2] * A[3]) * (B[0] + l[0] * B[1] + l[1] * B[2] + l[2] * B[3]);
  const e = [[1 / Math.sqrt(1 - f), 0, 0, 0]];
  for (const v of [F, R, U]) {
    const w = [0, ...v];
    e.forEach((b, j) => { const k = g(w, b) * (j ? 1 : -1); for (let i = 0; i < 4; i++) w[i] -= k * b[i]; });
    const n = 1 / Math.sqrt(g(w, w));
    e.push(w.map((c) => c * n));
  }
  return { e, f, l };
}
// Photon momentum (covariant, p_t = -1) for the ray leaving the camera at screen tangents (tx, ty).
function launch(T, tx, ty) {
  const n = 1 / Math.sqrt(1 + tx * tx + ty * ty), [u, eF, eR, eU] = T.e;
  const pt0 = u[0] - (eF[0] + tx * eR[0] + ty * eU[0]) * n;
  const pv = [1, 2, 3].map((i) => -(eF[i] + tx * eR[i] + ty * eU[i]) * n);
  const Lc = pt0 + dot(T.l, pv), es = 1 / (pt0 - T.f * Lc);
  return pv.map((c, i) => (c + T.f * Lc * T.l[i]) * es);
}

// reference: old Cartesian integrator, fine steps, to large radius, recording plane crossings
function reference(x0, p0, a, fine = 30, rout = 4000) {
  const rh = M + Math.sqrt(M * M - a * a);
  let x = x0.slice(), p = p0.slice(); const cr = [];
  for (let i = 0; i < 4e6; i++) {
    const k1 = deriv(x, p, a);
    const h = -Math.max(0.03, 0.2 * (k1.r - 0.9 * rh)) / fine;
    const k2 = deriv(add(x, k1.dx, 0.5 * h), add(p, k1.dp, 0.5 * h), a);
    const k3 = deriv(add(x, k2.dx, 0.5 * h), add(p, k2.dp, 0.5 * h), a);
    const k4 = deriv(add(x, k3.dx, h), add(p, k3.dp, h), a);
    const x1 = [0, 1, 2].map(j => x[j] + h / 6 * (k1.dx[j] + 2 * k2.dx[j] + 2 * k3.dx[j] + k4.dx[j]));
    const p1 = [0, 1, 2].map(j => p[j] + h / 6 * (k1.dp[j] + 2 * k2.dp[j] + 2 * k3.dp[j] + k4.dp[j]));
    if (x[2] * x1[2] < 0) { const t = x[2] / (x[2] - x1[2]); const q = [x[0] + t * (x1[0] - x[0]), x[1] + t * (x1[1] - x[1])]; cr.push({ q, r: Math.sqrt(Math.max(q[0] * q[0] + q[1] * q[1] - a * a, 1e-9)) }); }
    x = x1; p = p1;
    const rn = kr(x, a);
    if (rn < rh + 0.05) return { captured: true, cr };
    if (rn > rout) return { captured: false, dir: norm(k1.dx.map(c => -c)), cr };
  }
}

// The shader's scheme: u = 1/r and the unit direction n in Mino time, one three-stage Nystrom step per
// 0.3 / sqrt(K + 2), events placed with cubic Hermite interpolation. `single` rounds the state to 32-bit
// floats after every step, to mimic the GPU.
function trace(x, p, a, o = {}) {
  const C = o.c || 0.3, single = o.single;
  const F = single ? f32 : (v => v);
  const rh = M + Math.sqrt(M * M - a * a), rm = M - Math.sqrt(M * M - a * a);
  const d = deriv(x, p, a);
  const r = d.r, mu = x[2] / r, s = Math.sqrt(Math.max(1 - mu * mu, 0));
  const cx = s > 1e-4 ? x[0] / s : r, cy = s > 1e-4 ? x[1] / s : a;   // (r + i a) e^{i phi~}
  const pth = mu * (p[0] * cx + p[1] * cy) - p[2] * r * s, ls = cx * p[1] - cy * p[0], lz = ls * s;
  const Q = pth * pth + mu * mu * (ls * ls - a * a);
  const K = Q + (lz - a) * (lz - a), c1 = a * a - a * lz;
  const Sg = r * r + a * a;
  const grv = x[0] * r * d.dx[0] + x[1] * r * d.dx[1] + x[2] * Sg / r * d.dx[2];
  const u0 = 1 / r;
  const v0 = Math.sign(grv) * Math.sqrt(Math.max((1 + c1 * u0 * u0) ** 2 - (1 - u0 + a * a * u0 * u0) * K * u0 * u0, 0));
  // Boyer-Lindquist azimuth: phi = phi~ - g(r)
  const g = a > 0 ? a / (rh - rm) * Math.log((r - rh) / (r - rm)) : 0;
  let ex = (cx * r + a * cy) / Sg, ey = (cy * r - a * cx) / Sg;
  { const cg = Math.cos(-g), sg = Math.sin(-g); [ex, ey] = [ex * cg - ey * sg, ex * sg + ey * cg]; }
  const n0 = [s * ex, s * ey, mu];
  const m0 = [-(pth * mu * ex - ls * ey), -(pth * mu * ey + ls * ex), pth * s];
  const A2 = c1 * c1 - a * a * K;
  const lam = Q + lz * lz;
  // accelerations as functions of position only: [u'', n'' (3)], and psi'
  const acc = (u, nx, ny, nz) => { const k = lam + 2 * a * a * nz * nz; return [(2 * c1 - K) * u + 1.5 * K * u * u + 2 * A2 * u * u * u, -k * nx, -k * ny, -k * nz + a * a * nz]; };
  const dps = (u) => -a * u * (1 - a * lz * u) / (1 - u + a * a * u * u);
  const f = (y) => { const q = acc(y[0], y[2], y[3], y[4]); return [y[1], q[0], y[5], y[6], y[7], q[1], q[2], q[3], dps(y[0])]; };
  const h = C / Math.sqrt(K + 2), uh = 1 / (rh + 0.05);
  const cr = []; let steps = 0;
  let y = [u0, v0, ...n0, ...m0, 0].map(F);
  const ax = (y, k, t) => y.map((c, j) => c + t * k[j]);
  for (let i = 0; i < (o.max || 64); i++) {
    const P = [y[0], y[2], y[3], y[4]], V = [y[1], y[5], y[6], y[7]];
    const a1 = acc(...P), Pm = P.map((c, j) => c + 0.5 * h * V[j] + h * h / 8 * a1[j]), a2 = acc(...Pm), Pe = P.map((c, j) => c + h * V[j] + h * h / 2 * a2[j]), a3 = acc(...Pe);
    const P1 = P.map((c, j) => c + h * V[j] + h * h / 6 * (a1[j] + 2 * a2[j])), V1 = V.map((c, j) => c + h / 6 * (a1[j] + 4 * a2[j] + a3[j]));
    const ps1 = y[8] + h / 6 * (dps(P[0]) + 4 * dps(Pm[0]) + dps(P1[0]));
    const y1 = [P1[0], V1[0], P1[1], P1[2], P1[3], V1[1], V1[2], V1[3], ps1].map(F);
    const k1 = f(y);
    steps++;
    const ev = y[4] * y1[4] < 0 || y1[0] <= 0, e1 = ev ? f(y1) : null;
    const herm = (j, t) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y[j] + (t3 - 2 * t2 + t) * h * k1[j] + (-2 * t3 + 3 * t2) * y1[j] + (t3 - t2) * h * e1[j]; };
    const dherm = (j, t) => { const t2 = t * t; return (6 * t2 - 6 * t) * y[j] + (3 * t2 - 4 * t + 1) * h * k1[j] + (-6 * t2 + 6 * t) * y1[j] + (3 * t2 - 2 * t) * h * e1[j]; };
    const root = (j) => { let t = y[j] / (y[j] - y1[j]); for (let q = 0; q < 2; q++) t -= herm(j, t) / dherm(j, t); return t; };
    const rot = (vx, vy, ps) => { const c = Math.cos(ps), sn = Math.sin(ps); return [vx * c - vy * sn, vx * sn + vy * c]; };
    let tEnd = 2;
    if (y1[0] <= 0) tEnd = root(0);
    if (y[4] * y1[4] < 0) {
      const t = root(4);
      if (t <= tEnd) { const rc = 1 / herm(0, t), qx = herm(2, t), qy = herm(3, t), nn = Math.sqrt(rc * rc + a * a) / Math.hypot(qx, qy), q = rot(qx * nn, qy * nn, herm(8, t)); cr.push({ q, r: rc }); }
    }
    if (y1[0] <= 0) { const e = rot(herm(2, tEnd), herm(3, tEnd), herm(8, tEnd)); return { captured: false, dir: norm([e[0], e[1], herm(4, tEnd)]), cr, steps }; }
    y = y1;
    { const il = 1 / Math.hypot(y[2], y[3], y[4]); y[2] = F(y[2] * il); y[3] = F(y[3] * il); y[4] = F(y[4] * il); }
    if (y[0] > uh) return { captured: true, cr, steps };
  }
  return { captured: true, cr, steps, ranOut: true };
}

// ---------------------------------------------------------------- 1. shadow outline vs Bardeen (1973)
// Critical curve seen from infinity at inclination th: spherical photon orbits of radius r give
//   xi  = -(r^3 - 3 M r^2 + a^2 r + a^2 M) / (a (r - M))
//   eta = -r^3 (r^3 - 6 M r^2 + 9 M^2 r - 4 a^2 M) / (a^2 (r - M)^2)
//   alpha = -xi / sin(th),  beta = +/- sqrt(eta + a^2 cos^2(th) - xi^2 cot^2(th))
function bardeen(a, th, n = 4000) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const r = M + (4 * M - M) * i / n + 1e-9; // spherical photon orbits lie between the pro- and retrograde radii
    const xi = -(r ** 3 - 3 * M * r * r + a * a * r + a * a * M) / (a * (r - M));
    const eta = -(r ** 3) * (r ** 3 - 6 * M * r * r + 9 * M * M * r - 4 * a * a * M) / (a * a * (r - M) ** 2);
    const b2 = eta + a * a * Math.cos(th) ** 2 - xi * xi / Math.tan(th) ** 2;
    if (b2 >= 0) { const al = -xi / Math.sin(th), be = Math.sqrt(b2); pts.push([al, be], [al, -be]); }
  }
  return pts;
}
function shadowTest(spin, incDeg) {
  const a = spin * M, th = incDeg * Math.PI / 180, r0 = 2000;
  const xc = [r0 * Math.sin(th), 0, r0 * Math.cos(th)];
  const F = norm(xc.map((c) => -c)), R = norm(cross(F, [0, 0, 1])), U = cross(R, F);
  const T = tetrad(xc, a, F, R, U);
  const ref = bardeen(a, th);
  // centre of the analytic curve, then for each direction from it find the shadow edge by bisection
  const cx = ref.reduce((s, q) => s + q[0], 0) / ref.length;
  let worst = 0, mean = 0, flips = 0;
  const N = 72;
  for (const flip of [1, -1]) {
    let w = 0, m = 0;
    for (let k = 0; k < N; k++) {
      const ang = 2 * Math.PI * (k + 0.5) / N, c = Math.cos(ang), s = Math.sin(ang);
      const captured = (rho) => trace(xc, launch(T, flip * (cx + rho * c) / r0, rho * s / r0), a, { single: true }).captured;
      let lo = 0, hi = 8;
      for (let it = 0; it < 40; it++) { const mid = 0.5 * (lo + hi); if (captured(mid)) lo = mid; else hi = mid; }
      const edge = [cx + lo * c, lo * s];
      let d = Infinity;
      for (const q of ref) d = Math.min(d, Math.hypot(q[0] - edge[0], q[1] - edge[1]));
      w = Math.max(w, d); m += d / N;
    }
    if (flip === 1 || w < worst) { worst = w; mean = m; flips = flip; }
  }
  return { spin, incDeg, maxErr: worst, meanErr: mean, mirror: flips };
}

// ---------------------------------------------------------------- 2. against the Cartesian integrator
// A grid of rays from one viewpoint: final sky direction, capture, and the radii at which the path crosses
// the disk's plane, compared with the independent reference.
function agreementTest(spin, elDeg, r0) {
  const a = spin * M, e = elDeg * Math.PI / 180, xc = [r0 * Math.cos(e), 0, r0 * Math.sin(e)];
  const F = norm(xc.map((c) => -c)), R = norm(cross(F, [0, 0, 1])), U = cross(R, F), T = tetrad(xc, a, F, R, U);
  const errs = []; let mism = 0, steps = 0, n = 0, wr = 0;
  for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
    const k = 28.8 / r0 * (Math.abs(i) < 4 ? 1 : 2.5), p0 = launch(T, i * 0.02 * k + 0.0004, j * 0.02 * k + 0.0003);
    const A = reference(xc, p0, a, 8), B = trace(xc, p0, a, { single: true });
    steps += B.steps; n++;
    if (A.captured !== B.captured) { mism++; continue; }
    if (!A.captured) errs.push(Math.acos(Math.min(1, dot(A.dir, B.dir))));
    if (A.cr.length === B.cr.length) A.cr.forEach((c, q) => { if (c.r > 1.1 && c.r < 15) wr = Math.max(wr, Math.abs(c.r - B.cr[q].r) / c.r); });
  }
  errs.sort((x, y) => x - y);
  return { spin, elDeg, r0, rays: n, steps: steps / n, mism, median: errs[errs.length >> 1], p95: errs[Math.floor(errs.length * 0.95)], max: errs[errs.length - 1], diskRel: wr };
}

// ---------------------------------------------------------------- 3. zero spin vs Schwarzschild
// Independent reference: the orbit equation u'' = -u + 1.5 u^2 (u = 1/r, r_s = 1), integrated finely.
function schwarzschildDeflection(r0, chi) { // chi = angle between the ray and the direction to the hole
  const u0 = 1 / r0;
  let u = u0, v = u0 * Math.sqrt(1 - u0) * Math.cos(chi) / Math.sin(chi), phi = 0;
  const h = 1e-4, acc = (q) => -q + 1.5 * q * q;
  for (let i = 0; i < 4e6; i++) {
    const k1u = v, k1v = acc(u), k2u = v + 0.5 * h * k1v, k2v = acc(u + 0.5 * h * k1u);
    const k3u = v + 0.5 * h * k2v, k3v = acc(u + 0.5 * h * k2u), k4u = v + h * k3v, k4v = acc(u + h * k3u);
    const un = u + h / 6 * (k1u + 2 * k2u + 2 * k3u + k4u), vn = v + h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
    if (un <= 0) return phi + h * u / (u - un); // escaped: total angle swept, measured from the outward radial direction
    if (un >= 1) return null; // captured
    u = un; v = vn; phi += h;
  }
  return null;
}
function zeroSpinTest() {
  const r0 = 28.8, xc = [r0, 0, 0], F = [-1, 0, 0], R = [0, 1, 0], U = [0, 0, 1];
  const T = tetrad(xc, 0, F, R, U);
  const rows = [];
  for (const deg of [6, 8, 12, 20, 35]) {
    const chi = deg * Math.PI / 180;
    const want = schwarzschildDeflection(r0, chi); // final direction angle from +x, in the plane
    const ray = (o) => { const t = trace(xc, launch(T, Math.tan(chi), 0), 0, o); return t.captured ? null : Math.atan2(t.dir[1], t.dir[0]); };
    const got = ray({ single: true }), fine = ray({ c: 0.015, max: 1e5 });
    const wrap = (d) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    rows.push({ deg, reference: want, shaderSteps: got, errShader: wrap(got - want), errFine: wrap(fine - want) });
  }
  // shadow radius at zero spin: critical impact parameter is 3 sqrt(3)/2 r_s
  const far = 2000, Tf = tetrad([far, 0, 0], 0, F, R, U);
  let lo = 0, hi = 8;
  for (let it = 0; it < 50; it++) { const mid = 0.5 * (lo + hi); if (trace([far, 0, 0], launch(Tf, mid / far, 0), 0, { single: true }).captured) lo = mid; else hi = mid; }
  return { rows, shadowRadius: lo, expected: 1.5 * Math.sqrt(3) };
}

// ---------------------------------------------------------------- run
const deg = (r) => (r * 180 / Math.PI).toFixed(4) + '°';
console.log('1. Shadow outline vs Bardeen (1973), observer at r = 2000 r_s. Errors in units of r_s (shadow is ~5 r_s across).');
for (const [s, i] of [[0.9, 83], [0.9, 60], [0.9, 30], [0.7, 83], [0.5, 83], [0.2, 60], [0.95, 83], [0.99, 83], [0.998, 60]]) {
  const t = shadowTest(s, i);
  console.log(`   spin ${s}, inclination ${i}°: max ${t.maxErr.toFixed(4)}, mean ${t.meanErr.toFixed(4)}${t.mirror < 0 ? '  (mirrored left-right)' : ''}`);
}
console.log('2. Against an independent integrator (Cartesian Kerr-Schild, fine steps): 441 rays per viewpoint.');
for (const [s, el, r0] of [[0.9, 7, 28.8], [0.9, 58, 20], [0.9, 89.5, 12], [0.9, 1.2, 26], [0.5, 40, 150], [0.998, 30, 28.8]]) {
  const t = agreementTest(s, el, r0);
  console.log(`   spin ${s}, elevation ${el}°, distance ${r0}: ${t.steps.toFixed(1)} steps a ray; capture disagreements ${t.mism}; sky direction error median ${deg(t.median)}, 95% ${deg(t.p95)}, max ${deg(t.max)}; disk radius error max ${(t.diskRel * 100).toFixed(3)}%`);
}
console.log('3. Zero spin vs the Schwarzschild orbit equation (camera at 28.8 r_s).');
const z = zeroSpinTest();
for (const r of z.rows) console.log(`   ray ${r.deg}° off-centre: error with the shader's steps ${deg(r.errShader)}, with 20x finer steps ${deg(r.errFine)}`);
console.log(`   shadow radius at zero spin: ${z.shadowRadius.toFixed(5)} r_s, expected ${z.expected.toFixed(5)}`);
