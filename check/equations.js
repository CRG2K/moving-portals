// Puts the solution of src/field.js into the equations of THEORY.md. Derivatives come from finite differences at random points
// around 12 pairs of mouths with random places, velocities and accelerations.
//
//   L = |v + A|^2 / 2 - phi
//   div A = 0,  lap A = 0,  lap phi = S:S  with  S = (grad A + (grad A)^T) / 2
//   door: v + A turns from one mouth to the other, phi and L are the same on both sides
//
// `cloud` tests the condition behind these equations: the volume of a small cloud of balls that rest relative to each other
// stays constant to second order in time, for every velocity of the cloud. All velocities are relative to the midpoint of
// the mouths.
//
//   node check/equations.js [order, 9]
global.Field = require('../src/field.js');
const { add, sc, dot, cr, mv, tv, mul, turn, rel, lab, vat, thruV } = Field,
  L = +(process.argv[2] || 9),
  F = Field(L, L + 2, 2 * L + 4),
  no = v => Math.hypot(...v),
  AXES = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ],
  Z = [0, 0, 0],
  worst = {},
  size = { A: 0, 'S:S': 0, g: 0 };
let s = 9;
const r = (a = 1) => (((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1) * a,
  vec = a => [r(a), r(a), r(a)],
  note = (L, k, v) => (L[k] = Math.max(L[k] || 0, Math.abs(v)));

for (let q = 0; q < 12; q++) {
  const V = vec(1),
    a = vec(1),
    mouth = e => ({
      c: [r(0.3), r(0.3), 1.1 * e],
      Q: turn(vec(0.8), 1),
      V: sc(V, -e),
      O: vec(1),
      a: sc(a, -e),
      dO: vec(1)
    }),
    g = [mouth(-1), mouth(1)],
    at = t =>
      g.map(m => ({
        ...m,
        c: add(add(m.c, m.V, t), m.a, (t * t) / 2),
        V: add(m.V, m.a, t),
        O: add(m.O, m.dO, t),
        Q: mul(turn(add(m.O, m.dO, t / 2), t), m.Q)
      })),
    t = 2e-3,
    [S, S1, S0] = [0, t, -t].map(t => F.now(at(t), Z, 0)),
    // U: the part of L without v
    f = (x, now = S) => {
      const e = F.field(now, x);
      return { A: e.A, w: e.w, g: e.g, U: -e.phi, phi: e.phi + dot(e.A, e.A) / 2 };
    };
  for (let i = 0; i < 12; i++) {
    let x;
    const close = m => {
      const y = rel(m, x),
        b = Math.hypot(y[0], y[1]);
      return Math.hypot(b - 1, y[2]) < 0.35 || (b < 1.1 && Math.abs(y[2]) < 0.15);
    };
    do x = vec(1.8);
    while (g.some(close));
    const h = 0.02,
      o = f(x),
      p = AXES.map(a => [1, -1, 2, -2].map(n => f(add(x, a, n * h)))),
      slope = (d, k) => (8 * (k(p[d][0]) - k(p[d][1])) - (k(p[d][2]) - k(p[d][3]))) / (12 * h),
      lap = k => p.reduce((s, q) => s + (16 * (k(q[0]) + k(q[1])) - (k(q[2]) + k(q[3])) - 30 * k(o)) / (12 * h * h), 0),
      J = [0, 1, 2].map(d => [0, 1, 2].map(e => slope(d, q => q.A[e])));
    let SS = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) SS += ((J[a][b] + J[b][a]) / 2) ** 2;
    note(worst, 'div A', J[0][0] + J[1][1] + J[2][2]);
    for (let e = 0; e < 3; e++)
      note(
        worst,
        'lap A',
        lap(q => q.A[e])
      );
    note(worst, 'lap phi - S:S', lap(q => q.phi) - SS);
    const rate = sc(add(f(x, S1).A, f(x, S0).A, -1), 1 / (2 * t));
    for (let e = 0; e < 3; e++) note(worst, 'g = grad U - dA/dt', o.g[e] - slope(e, q => q.U) + rate[e]);
    // A cloud with the common velocity u and no rotation has the velocities u - w x d in the frame of the solver. The second
    // time derivative of its volume, divided by the volume, is div (g + 2 v x w) + 2 w.w.
    const u = vec(3),
      grow = AXES.reduce(
        (s, a, e) => {
          const b = [1, -1, 2, -2].map(
            (n, i) => p[e][i].g[e] + 2 * cr(add(u, cr(o.w, sc(a, n * h)), -1), p[e][i].w)[e]
          );
          return s + (8 * (b[0] - b[1]) - (b[2] - b[3])) / (12 * h);
        },
        2 * dot(o.w, o.w)
      );
    note(worst, 'cloud', grow);
    note(size, 'A', no(o.A));
    note(size, 'S:S', SS);
    note(size, 'g', no(o.g));
  }
  for (let i = 0; i < 12; i++) {
    const a = r(4),
      b = 0.75 * Math.sqrt(Math.abs(r())),
      k = i & 1,
      z = i & 2 ? 1e-7 : -1e-7,
      // the same place next to mouth k and, on the other side of the door, next to its partner
      y = [b * Math.cos(a), b * Math.sin(a)],
      x = lab(g[k], [...y, z]),
      x2 = lab(g[k ^ 1], [...y, -z]),
      [near, far] = [f(x), f(x2)],
      v = vec(1),
      v2 = thruV(g, k, x, v)[1],
      turned = (q, k, x) => tv(g[k].Q, add(q.A, vat(g[k], x))),
      value = (v, q) => dot(v, v) / 2 + dot(q.A, v) + q.U;
    note(worst, 'door: v + A', no(add(turned(near, k, x), turned(far, k ^ 1, x2), -1)));
    // The solver leaves out the part of A that circles through the portal. It changes L by a time derivative, dX/dt at the door.
    const X = k ? -S.dX : S.dX;
    note(worst, 'door: phi', near.phi - far.phi - X);
    note(worst, 'door: L', value(v, near) - value(v2, far) + X);
  }
}
const list = L =>
    Object.entries(L)
      .map(([k, v]) => `|${k}| ${v.toFixed(2)}`)
      .join(', '),
  limit = 1e-3,
  bad = Object.values(worst).filter(v => !(v < limit)).length;
console.log(`${L} orders of basis functions. Largest values: ${list(size)}. Largest errors, limit ${limit}:`);
for (const [k, v] of Object.entries(worst)) console.log(`  ${k.padEnd(20)} ${v.toExponential(1)}`);
process.exitCode = bad ? 1 : 0;
