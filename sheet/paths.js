// Paths of small cubes on the slice while the orange portal slides or spins and the blue one rests. The full equations of
// the simulation: x'' = g + 2 x' x w. Writes the cubes' places in the room and their angles to /tmp/paths.json.
const Field = require('../src/field.js'),
  fs = require('fs'),
  { turn, mul } = Field,
  F = Field(6, 8, 16),
  faceX = turn([0, 1, 0], Math.PI / 2),
  B = -1.875; // the blue portal, unless a run says otherwise
const d1 = (f, t, h = 1e-3) => (f(t + h) - f(t - h)) / 2 / h,
  d2 = (f, t, h = 1e-3) => (f(t + h) - 2 * f(t) + f(t - h)) / h / h;
// a run: c(t) and a(t) are the place and the angle of the orange portal
const run = ({ b = B, c, a, T, x0, v0 = [0, 0], h = 1 / 120 }) => {
  const S = (k, t) => (k ? [c(t), a(t), d1(c, t), d1(a, t), d2(c, t), d2(a, t)] : [b, 0, 0, 0, 0, 0]),
    mouth = (k, t) => {
      const [x, an, v, w, e, dw] = S(k, t);
      return { c: [x, 0, 0], Q: mul(turn([0, 1, 0], -an), faceX), V: [v, 0, 0], O: [0, -w, 0], a: [e, 0, 0], dO: [0, -dw, 0] };
    },
    loc = (k, t, x) => {
      const [cx, an] = S(k, t), X = x[0] - cx, C = Math.cos(an), N = Math.sin(an);
      return [X * C + x[1] * N, -X * N + x[1] * C];
    };
  let x = x0.slice(), v = v0.slice(), th = 0, trips = 0;
  const out = [],
    every = Math.round(1 / 30 / h);
  let last = [0, 0, 0]; // passages so far, the portal entered last, the side it was entered from
  for (let i = 0; i * h < T; i++) {
    const t = i * h;
    if (i % every == 0) out.push([...x, th, ...last].map(q => +q.toFixed(4)));
    const M = F.now([mouth(0, t + h / 2), mouth(1, t + h / 2)], [0, 0, 0], 0),
      m = [x[0] + (v[0] * h) / 2, x[1] + (v[1] * h) / 2],
      f = F.field(M, [m[0], 0, m[1]]),
      acc = u => [f.g[0] - 2 * u[1] * f.w[1], f.g[2] + 2 * u[0] * f.w[1]],
      p = acc(v), q = acc([v[0] + (p[0] * h) / 2, v[1] + (p[1] * h) / 2]),
      P = [0, 1].map(k => loc(k, t, x));
    v = [v[0] + q[0] * h, v[1] + q[1] * h];
    x = [x[0] + v[0] * h, x[1] + v[1] * h];
    th += f.w[1] * h;
    for (const k of [0, 1]) {
      const n = loc(k, t + h, x);
      if (P[k][0] * n[0] >= 0 || Math.abs(n[1]) >= 1) continue;
      // through the door: the velocity in the axes of the door stays
      const [, an, V, w] = S(k, t + h), [cy, bn, Y, z] = S(1 - k, t + h), r = [x[0] - S(k, t + h)[0], x[1]],
        u = [v[0] - V + w * r[1], v[1] - w * r[0]], C = Math.cos(bn - an), N = Math.sin(bn - an),
        s = [Math.cos(bn) * n[0] - Math.sin(bn) * n[1], Math.sin(bn) * n[0] + Math.cos(bn) * n[1]];
      v = [u[0] * C - u[1] * N + Y - z * s[1], u[0] * N + u[1] * C + z * s[0]];
      x = [cy + s[0], s[1]];
      th += bn - an;
      last = [++trips, k, Math.sign(P[k][0])];
      break;
    }
    if (Math.hypot(...x) > 30) break;
  }
  return out;
};
module.exports = { run, B };
if (require.main === module) {
  // looks for throws that enter and leave the picture on their own
  const P = 2 * Math.PI, inside = p => Math.abs(p[0]) < 6 && Math.abs(p[1]) < 3.4;
  for (const v of [1.2, 1.3, 1.4]) for (const y of [-0.7, -0.4, 0.4]) for (let f = 0; f < 3.1; f += 0.4) {
    const r = run({ b: -2.5, c: () => 2.5, a: t => (P / 5) * t + f, v0: [-v, 0], T: 14, x0: [6.1, y], h: 1 / 60 }), end = r.findIndex((p, i) => i > 20 && !inside(p));
    const pass = r.map((p, i) => i && p[3] != r[i - 1][3] ? (i / 30).toFixed(1) + 's y ' + r[i][1].toFixed(2) : 0).filter(Boolean);
    if (pass.length && Math.abs(r.find(p => p[3])[1]) < 0.45) console.log('spin v', v, 'y', y, 'phase', f.toFixed(1), 'leaves after', (end / 30).toFixed(1), 'at', end > 0 ? r[end].slice(0, 2).map(q => q.toFixed(1)).join(',') : '-', '| passes:', pass.join(' ; '));
  }
}
