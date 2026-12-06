// Numerical checks of the light-path integrator used in src/index.html (the KERR shader).
// This is a line-for-line port of the shader's `deriv` and its stepping rule to JavaScript, so it
// tests the equations and the step scheme. It does not run the GPU code itself.
//
//   node tools/verify.mjs
//
// Units as in the shader: r_s = 1, so M = 1/2 and the spin parameter is a = a* / 2.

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

// Trace one ray backwards with the shader's RK4 and step rule. `single` rounds the state to 32-bit
// floats after every step, to mimic the GPU. `fine` shrinks the steps (reference solution).
// innermost (prograde, equatorial) photon orbit: nothing that gets well inside it comes back out
const rph = (a) => 2 * M * (1 + Math.cos(2 / 3 * Math.acos(-a / M)));
const FAR = +process.env.FAR || 1e9, K = +process.env.K || 0.2, HMIN = +process.env.HMIN || 0.03, CAP = +process.env.CAP || 0;
function trace(x0, p0, a, { single = false, fine = 1, track = null } = {}) {
  const rh = M + Math.sqrt(M * M - a * a), resc = Math.max(1.15 * Math.hypot(...x0), 40), rcap = CAP ? rh + 0.4 * (rph(a) - rh) : rh + 0.05;
  let x = x0.slice(), p = p0.slice(), vd = [0, 0, 0];
  for (let i = 0; i < 120 * fine * 40; i++) {
    const k1 = deriv(x, p, a);
    const sm = Math.min(1, Math.max(0, (k1.r - 7) / 15)), ss = sm * sm * (3 - 2 * sm);
    const h = -Math.max(HMIN, (K + (0.5 - K) * ss) * (k1.r - 0.9 * rh)) / fine;
    const k2 = deriv(add(x, k1.dx, 0.5 * h), add(p, k1.dp, 0.5 * h), a);
    if (k1.r > FAR && fine === 1) {
      // far from the hole the path is nearly straight: the two-stage midpoint rule is enough
      for (let j = 0; j < 3; j++) { x[j] += h * k2.dx[j]; p[j] += h * k2.dp[j]; if (single) { x[j] = f32(x[j]); p[j] = f32(p[j]); } }
    } else {
      const k3 = deriv(add(x, k2.dx, 0.5 * h), add(p, k2.dp, 0.5 * h), a);
      const k4 = deriv(add(x, k3.dx, h), add(p, k3.dp, h), a);
      for (let j = 0; j < 3; j++) {
        x[j] += h / 6 * (k1.dx[j] + 2 * k2.dx[j] + 2 * k3.dx[j] + k4.dx[j]);
        p[j] += h / 6 * (k1.dp[j] + 2 * k2.dp[j] + 2 * k3.dp[j] + k4.dp[j]);
        if (single) { x[j] = f32(x[j]); p[j] = f32(p[j]); }
      }
    }
    vd = k1.dx.map((c) => -c);
    if (track) track(x, p);
    const rn = kr(x, a);
    if (rn < rcap) return { captured: true, x, p };
    if (rn > resc && rn > k1.r) return { captured: false, dir: norm(vd), x, p };
    if (i >= 120 * fine - 1 && fine === 1) return { captured: true, x, p, ranOut: true };
  }
  return { captured: true, x, p, ranOut: true };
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
      const captured = (rho) => trace(xc, launch(T, flip * (cx + rho * c) / r0, rho * s / r0), a).captured;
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

// ---------------------------------------------------------------- 2. conserved quantities along rays
function conservationTest(spin, single) {
  const a = spin * M;
  const el = 7 * Math.PI / 180, r0 = 28.8;
  const xc = [r0 * Math.cos(el), 0, r0 * Math.sin(el)];
  const F = norm(xc.map((c) => -c)), R = norm(cross(F, [0, 0, 1])), U = cross(R, F);
  const T = tetrad(xc, a, F, R, U);
  let wH = 0, wL = 0, wQ = 0, rays = 0;
  for (let i = -12; i <= 12; i++) for (let j = -8; j <= 8; j++) {
    const p0 = launch(T, i * 0.05 + 0.011, j * 0.05 + 0.007);
    const I0 = invariants(xc, p0, a);
    const scale = Math.max(1, Math.abs(I0.Lz)), qs = Math.max(1, Math.abs(I0.Q));
    trace(xc, p0, a, { single, track: (x, p) => {
      if (kr(x, a) < 1.1) return; // inside the disk's inner edge nothing is drawn
      const I = invariants(x, p, a);
      wH = Math.max(wH, Math.abs(I.H));
      wL = Math.max(wL, Math.abs(I.Lz - I0.Lz) / scale);
      wQ = Math.max(wQ, Math.abs(I.Q - I0.Q) / qs);
    } });
    rays++;
  }
  return { spin, single, rays, maxH: wH, maxRelLz: wL, maxRelQ: wQ };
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
    const got = ray({}), fine = ray({ fine: 20 });
    // the reference angle is where the ray ends up at infinity; the integrator stops at r = 40, so compare
    // both the shader's step size and a 20x finer run to separate step error from the early stop
    const wrap = (d) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    rows.push({ deg, reference: want, shaderSteps: got, errShader: wrap(got - want), errFine: wrap(fine - want) });
  }
  // shadow radius at zero spin: critical impact parameter is 3 sqrt(3)/2 r_s
  const far = 2000, Tf = tetrad([far, 0, 0], 0, F, R, U);
  let lo = 0, hi = 8;
  for (let it = 0; it < 50; it++) { const mid = 0.5 * (lo + hi); if (trace([far, 0, 0], launch(Tf, mid / far, 0), 0).captured) lo = mid; else hi = mid; }
  return { rows, shadowRadius: lo, expected: 1.5 * Math.sqrt(3) };
}

// ---------------------------------------------------------------- run
const deg = (r) => (r * 180 / Math.PI).toFixed(4) + '°';
console.log('1. Shadow outline vs Bardeen (1973), observer at r = 2000 r_s. Errors in units of r_s (shadow is ~5 r_s across).');
for (const [s, i] of [[0.9, 83], [0.9, 60], [0.9, 30], [0.7, 83], [0.5, 83], [0.2, 60], [0.95, 83]]) {
  const t = shadowTest(s, i);
  console.log(`   spin ${s}, inclination ${i}°: max ${t.maxErr.toFixed(4)}, mean ${t.meanErr.toFixed(4)}${t.mirror < 0 ? '  (mirrored left-right)' : ''}`);
}
console.log('2. Conserved quantities along 425 rays from the opening viewpoint (spin 0.9), outside the disk\'s inner edge.');
for (const single of [false, true]) {
  const t = conservationTest(0.9, single);
  console.log(`   ${single ? '32-bit state' : '64-bit      '}: max |H| ${t.maxH.toExponential(2)}, max relative drift L_z ${t.maxRelLz.toExponential(2)}, Carter Q ${t.maxRelQ.toExponential(2)}`);
}
console.log('3. Zero spin vs the Schwarzschild orbit equation (camera at 28.8 r_s).');
const z = zeroSpinTest();
for (const r of z.rows) console.log(`   ray ${r.deg}° off-centre: error with the shader's steps ${deg(r.errShader)}, with 20x finer steps ${deg(r.errFine)}`);
console.log(`   shadow radius at zero spin: ${z.shadowRadius.toFixed(5)} r_s, expected ${z.expected.toFixed(5)}`);
