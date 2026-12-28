// The simulation in two dimensions. A portal is an opening between two end points in the plane, half a width of 1 to each side of its centre.
// Points are complex numbers [x, y].
//
// The theory is the one of THEORY.md. Without turning portals A is a gradient, and a body feels only an acceleration that does not depend on its
// velocity. Portals that turn relative to each other have no solution in the plane: curl A would have to be the same everywhere, but it has to
// change by twice the difference of the turning rates on the way through the opening.
//
// Everything below follows from one function. Let w be the place in the axes of a portal and zeta = w - sqrt(w^2 - 1). Then
//   h = Re [F(zeta_1) - F(zeta_2)],  F = q log zeta + sum c_n zeta^n,  n = 1..N
// is harmonic away from the four end points, vanishes far away, and has the weakest singularity at the end points. Only the end points matter: the
// opening is wherever we put the cut of the square root. The numbers q and c_n follow from comparing both sides at points of the actual opening,
// which can be flat or bulge up to a half circle.
const Plane = (() => {
  const N = 10, // terms of F
    M = 18, // points on the opening where both sides are compared
    U = 2 * N + 1, // unknowns: q, then the real and the imaginary parts of c_n
    RIM = 0.065,
    ROOM = [4.4, 4.3],
    { hypot, cos, sin, abs, sqrt, min, max, sign, PI } = Math;
  const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1]],
    sc = (a, k) => [a[0] * k, a[1] * k],
    mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
    con = a => [a[0], -a[1]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1],
    cr = (a, b) => a[0] * b[1] - a[1] * b[0],
    rot = a => [cos(a), sin(a)],
    no = a => hypot(a[0], a[1]);

  // ---- the opening ------------------------------------------------------------------------------------------------------------
  // `h` is the height of its middle: 0 for a straight opening, 1 or -1 for a half circle.
  const between = (w, h) => {
    // whether w lies between the straight line and the bulging opening
    if (abs(h) < 1e-9 || w[1] * h <= 0) return false;
    const y = (h * h - 1) / (2 * h);
    return w[0] * w[0] + (w[1] - y) ** 2 < ((1 + h * h) / (2 * h)) ** 2;
  };
  // Whether the straight way from a to b, in the axes of a portal, goes through the opening
  const crosses = (a, b, h) => {
    let c = false;
    if (a[1] > 0 != b[1] > 0) c = abs(a[0] + ((b[0] - a[0]) * a[1]) / (a[1] - b[1])) < 1;
    return c != (between(a, h) != between(b, h));
  };
  // Points of the opening with their normals
  const points = h => {
    const L = [];
    for (let i = 0; i < M; i++) {
      const s = cos((PI * (i + 0.5)) / M);
      if (abs(h) < 1e-9) L.push({ y: [s, 0], n: [0, 1] });
      else {
        const f = 2 * Math.atan(h), // half the angle of the arc
          R = 1 / sin(f),
          a = f * s;
        L.push({ y: [R * sin(a), R * (cos(a) - cos(f))], n: [sin(a), cos(a)] });
      }
    }
    return L;
  };

  // ---- the field --------------------------------------------------------------------------------------------------------------
  // zeta and s = sqrt(w^2 - 1) at w. `way` 1 or -1 picks the side for a point on the opening, 0 looks at the place itself.
  let zr, zi, sr, si;
  const root = (x, y, h, side) => {
    // sqrt(w - 1) sqrt(w + 1): its cut is the straight line between the end points
    const u = side ? x + 1e-13 * side * 0 : x,
      a = hypot(u - 1, y),
      b = hypot(u + 1, y),
      ar = sqrt(max(0, (a + u - 1) / 2)),
      ai = (y < 0 ? -1 : 1) * sqrt(max(0, (a - u + 1) / 2)),
      br = sqrt(max(0, (b + u + 1) / 2)),
      bi = (y < 0 ? -1 : 1) * sqrt(max(0, (b - u - 1) / 2));
    sr = ar * br - ai * bi;
    si = ar * bi + ai * br;
    let turn = false;
    if (!side) turn = between([x, y], h);
    else {
      // just above the opening (1) or just below it (-1)
      if (abs(h) < 1e-9) {
        if (side < 0) turn = y >= 0;
      } else turn = h > 0 ? side < 0 : side > 0;
    }
    if (turn) {
      sr = -sr;
      si = -si;
    }
    zr = x - sr;
    zi = y - si;
  };
  // Values and gradients of the basis at w: B[i] the value, D[2i..] the gradient in the axes of the portal
  const basis = (w, h, side, B, D) => {
    root(w[0], w[1], h, side);
    const z = [zr, zi],
      s2 = sr * sr + si * si,
      inv = [sr / s2, -si / s2];
    B[0] = Math.log(hypot(zr, zi));
    D[0] = -inv[0];
    D[1] = inv[1];
    let p = [1, 0];
    for (let n = 1; n <= N; n++) {
      p = mul(p, z);
      const d = mul(p, inv); // zeta^n' = -n zeta^n / s
      B[n] = p[0];
      B[N + n] = -p[1]; // Re (i zeta^n)
      D[2 * n] = -n * d[0];
      D[2 * n + 1] = n * d[1];
      D[2 * (N + n)] = n * d[1];
      D[2 * (N + n) + 1] = n * d[0];
    }
  };
  // Least squares by Householder reflections
  const solver = (A, m, n) => {
    const scale = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = 0; i < m; i++) s += A[i * n + j] ** 2;
      scale[j] = 1 / (sqrt(s) || 1);
      for (let i = 0; i < m; i++) A[i * n + j] *= scale[j];
    }
    const d = new Float64Array(n),
      beta = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = j; i < m; i++) s += A[i * n + j] ** 2;
      const a = A[j * n + j],
        r = a > 0 ? -sqrt(s) : sqrt(s);
      d[j] = r;
      A[j * n + j] = a - r;
      beta[j] = 1 / (s - a * r || 1);
      for (let k = j + 1; k < n; k++) {
        let t = 0;
        for (let i = j; i < m; i++) t += A[i * n + j] * A[i * n + k];
        t *= beta[j];
        for (let i = j; i < m; i++) A[i * n + k] -= t * A[i * n + j];
      }
    }
    return b => {
      for (let j = 0; j < n; j++) {
        let t = 0;
        for (let i = j; i < m; i++) t += A[i * n + j] * b[i];
        t *= beta[j];
        for (let i = j; i < m; i++) b[i] -= t * A[i * n + j];
      }
      const x = new Float64Array(n);
      for (let j = n - 1; j >= 0; j--) {
        let t = b[j];
        for (let k = j + 1; k < n; k++) t -= A[j * n + k] * x[k];
        x[j] = t / d[j];
      }
      for (let j = 0; j < n; j++) x[j] *= scale[j];
      return x;
    };
  };
  const B1 = new Float64Array(U),
    B2 = new Float64Array(U),
    D1 = new Float64Array(2 * U),
    D2 = new Float64Array(2 * U);
  // The condition h(portal 2) - h(portal 1) = r for places c, directions e and height h of the openings
  const setup = (c, e, h) => {
    const P = points(h),
      A = new Float64Array(2 * M * U),
      wt = P.map(p => {
        root(p.y[0], p.y[1], 0, 0);
        return hypot(sr, si);
      });
    const to = [mul(e[0], con(e[1])), mul(e[1], con(e[0]))]; // turns from the axes of portal k to those of the other
    P.forEach(({ y, n }, i) => {
      // own terms: portal 1 is seen from above and portal 2 from below
      basis(y, h, 1, B1, D1);
      basis(y, h, -1, B2, D2);
      for (let j = 0; j < U; j++) {
        A[2 * i * U + j] = -B2[j] - B1[j];
        A[(2 * i + 1) * U + j] = -wt[i] * (D2[2 * j] * n[0] + D2[2 * j + 1] * n[1] + D1[2 * j] * n[0] + D1[2 * j + 1] * n[1]);
      }
      // the terms of the other portal
      for (const k of [0, 1]) {
        const o = 1 - k,
          x = add(c[k], mul(e[k], y)),
          w = mul(add(x, c[o], -1), con(e[o])),
          m = mul(n, to[k]);
        basis(w, h, 0, B1, D1);
        // at portal 1 the other terms are -F(zeta_2), at portal 2 they are F(zeta_1): both enter h2 - h1 with a plus
        for (let j = 0; j < U; j++) {
          A[2 * i * U + j] += B1[j];
          A[(2 * i + 1) * U + j] += wt[i] * (D1[2 * j] * m[0] + D1[2 * j + 1] * m[1]);
        }
      }
    });
    return { c, e, h, P, wt, to, fit: solver(A, 2 * M, U) };
  };
  // First and second derivative of F(zeta) by w
  let f1r, f1i, f2r, f2i;
  const series = (K, x, y, h) => {
    root(x, y, h, 0);
    // p = sum n c_n zeta^n + q, and its derivative times zeta
    let pr = 0,
      pi = 0,
      qr = 0,
      qi = 0;
    for (let n = N; n >= 1; n--) {
      const a = n * K[n],
        b = n * K[N + n];
      pr += a;
      pi += b;
      qr += n * a;
      qi += n * b;
      let t = pr * zr - pi * zi;
      pi = pr * zi + pi * zr;
      pr = t;
      t = qr * zr - qi * zi;
      qi = qr * zi + qi * zr;
      qr = t;
    }
    pr += K[0];
    const s2 = sr * sr + si * si,
      ir = sr / s2,
      ii = -si / s2;
    // F' = -p / s
    f1r = -(pr * ir - pi * ii);
    f1i = -(pr * ii + pi * ir);
    // F'' = q / s^2 + p w / s^3
    const i2r = ir * ir - ii * ii,
      i2i = 2 * ir * ii,
      wr = x * ir - y * ii,
      wi = x * ii + y * ir,
      gr = qr + pr * wr - pi * wi,
      gi = qi + pr * wi + pi * wr;
    f2r = gr * i2r - gi * i2i;
    f2i = gr * i2i + gi * i2r;
  };
  // The part of the gradient of h that belongs to portal k at the place x, and its derivative along u
  const part = (S, K, k, x, u) => {
    const e = S.e[k],
      w = mul(add(x, S.c[k], -1), con(e)),
      g = k ? -1 : 1;
    series(K, w[0], w[1], S.h);
    const d = mul([f1r, f1i], con(e)), // dF/dz
      A = [g * d[0], -g * d[1]];
    if (!u) return [A];
    const t = mul(mul(mul([f2r, f2i], con(e)), con(e)), u);
    return [A, [g * t[0], -g * t[1]]];
  };
  // A for the velocities V in the frame of the midpoint
  const flow = (S, V) => {
    const d = add(mul(V[0], con(S.e[0])), mul(V[1], con(S.e[1])), -1),
      b = new Float64Array(2 * M);
    S.P.forEach(({ y, n }, i) => {
      b[2 * i] = dot(d, y);
      b[2 * i + 1] = S.wt[i] * dot(d, n);
    });
    return S.fit(b);
  };
  const split = (a, b) => [sc(add(a, b, -1), 0.5), sc(add(b, a, -1), 0.5)];
  // The acceleration of a body at any place, for portals with the places c, directions e, velocities V and accelerations a
  const solve = (g, h, G) => {
    const mean = (p, q) => sc(add(p, q), 0.5),
      C = mean(g[0].c, g[1].c),
      e = g.map(m => m.e),
      V = split(g[0].V, g[1].V),
      acc = split(g[0].a, g[1].a),
      half = split(g[0].c, g[1].c),
      still = g.every(m => !no(m.V) && !no(m.a)),
      S = setup(half, e, h),
      pull = add(G, mean(g[0].a, g[1].a), -1),
      K = still ? null : flow(S, V),
      b = new Float64Array(2 * M),
      dV = add(V[0], V[1], -1);
    S.P.forEach(({ y, n }, i) => {
      const x = [0, 1].map(k => add(half[k], mul(e[k], y))),
        m = [0, 1].map(k => mul(e[k], n));
      let v = dot(pull, add(x[1], x[0], -1)),
        s = dot(pull, add(m[1], m[0], -1));
      if (!still) {
        const p = part(S, K, 0, x[1], m[1]),
          q = part(S, K, 1, x[0], m[0]);
        v -= dot(dV, add(p[0], q[0]));
        s -= dot(dV, add(p[1], q[1]));
      }
      b[2 * i] = v;
      b[2 * i + 1] = S.wt[i] * s;
    });
    const F = S.fit(b);
    if (!still) {
      // how fast the terms of A change, from the places and velocities a moment before and after
      const t = 1e-4,
        [p, q] = [t, -t].map(t => {
          const c = half.map((x, k) => add(add(x, V[k], t), acc[k], (t * t) / 2));
          return flow(
            setup(c, e, h),
            V.map((v, k) => add(v, acc[k], t))
          );
        });
      for (let j = 0; j < U; j++) F[j] += (p[j] - q[j]) / (2 * t);
    }
    const R = { S, F, C, G, K, dV };
    return R;
  };
  let ax, ay, tr, ti;
  // The acceleration at (x, y), left in ax and ay. Its change from place to place, the tide, is a single complex number here, as the field is
  // the gradient of a harmonic function: tr + i ti.
  const pullAt = (f, x, y) => {
    const { S, F, C, G } = f;
    ax = G[0];
    ay = G[1];
    tr = ti = 0;
    for (let k = 0; k < 2; k++) {
      const e = S.e[k],
        dx = x - C[0] - S.c[k][0],
        dy = y - C[1] - S.c[k][1],
        g = k ? 1 : -1;
      series(F, dx * e[0] + dy * e[1], dy * e[0] - dx * e[1], S.h);
      // the gradient of the real part is the conjugate of dF/dz
      ax += g * (f1r * e[0] + f1i * e[1]);
      ay -= g * (f1i * e[0] - f1r * e[1]);
      // the second derivative by z, with the axes of the portal turned back
      const er = e[0] * e[0] - e[1] * e[1],
        ei = -2 * e[0] * e[1];
      tr += g * (f2r * er - f2i * ei);
      ti += g * (f2r * ei + f2i * er);
    }
  };
  const at = (f, x) => (pullAt(f, x[0], x[1]), [ax, ay]);
  // How fast two bodies next to each other are pulled apart or together: |acceleration of one minus that of the other| / their distance
  const tide = (f, x) => (pullAt(f, x[0], x[1]), hypot(tr, ti));
  return { tide, stretch: () => hypot(tr, ti), N, M, RIM, ROOM, add, sc, mul, con, dot, cr, rot, no, between, crosses, points, solve, at, pullAt, get: () => [ax, ay] };
})();
if (typeof module != 'undefined') module.exports = Plane;
