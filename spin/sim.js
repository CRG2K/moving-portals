// The sheet as springs: the edges keep their lengths, bending costs energy, a light pull holds the two outer edges, as in
// "Gluing". Nothing forces a symmetry, and nothing stops the sheet from passing through itself. The angle of the orange portal
// only enters through the lengths in the slice. Neighbours rub against each other (rub), which calms small trembling.
const Sim = (M, o = {}) => {
  const { ks = 40, kb = 1, pull = 0.1, dt = 0.012, damp = 0.998, rub = 2 } = o, n = M.X.length, p = Float64Array.from(M.X.flat()), v = new Float64Array(3 * n), f = new Float64Array(3 * n), ids = M.ids;
  const P = M.P, C = M.C, N = M.N, nr = M.nr;
  const at = (i, a) => { const [x, y] = P[i]; return M.own[i] ? [C + x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] : [x, y]; };
  const ringT = k => { const L = []; for (let i = 0; i < N; i++) { const a = nr + i, b = nr + (i + 1) % N, c = (i + k + N * 1000) % N, d = (c + 1) % N; L.push([a, c, d], [a, d, b]); } return L; };
  // springs and pairs of triangles; pts gives the places in the slice
  const make = (T, pts) => {
    const E = new Map();
    for (const t of T) for (let k = 0; k < 3; k++) {
      let a = t[k], b = t[(k + 1) % 3]; const c = t[(k + 2) % 3], A = pts(a), B = pts(b), Q = pts(c), cot = (u, w) => (u[0] * w[0] + u[1] * w[1]) / Math.abs(u[0] * w[1] - u[1] * w[0]), s = (a, b) => [b[0] - a[0], b[1] - a[1]], e = s(A, B), ar = Math.abs(e[0] * s(A, Q)[1] - e[1] * s(A, Q)[0]) / 2;
      let i = ids[a], j = ids[b], ca = cot(e, s(A, Q)), cb = cot(s(B, A), s(B, Q)); if (i > j) [i, j, ca, cb] = [j, i, cb, ca];
      const key = i * n + j; if (!E.has(key)) E.set(key, { i, j, l: Math.hypot(...e), w: [] }); E.get(key).w.push([ids[c], ca, cb, ar]);
    }
    return E;
  };
  const pack = E => { const e = [...E.values()], h = e.filter(q => q.w.length == 2); return { a: Int32Array.from(e.flatMap(q => [q.i, q.j])), l: Float64Array.from(e.map(q => q.l)), b: Int32Array.from(h.flatMap(q => [q.i, q.j, q.w[0][0], q.w[1][0]])), k: Float64Array.from(h.flatMap(({ w: [x, y] }) => { const s = Math.sqrt(3 / (x[3] + y[3])); return [(x[2] + y[2]) * s, (x[1] + y[1]) * s, -(x[1] + x[2]) * s, -(y[1] + y[2]) * s]; })) }; };
  // pairs with a triangle of the turning ring change with the angle, all others never do
  const rim = new Set(); for (let i = 0; i < N; i++) { rim.add(ids[i]); rim.add(ids[nr + i]); }
  const isRim = q => rim.has(q.i) && rim.has(q.j);
  const still = make(M.T, i => P[i]), fixed = pack(new Map([...still].filter(([, q]) => !isRim(q))));
  const nearT = M.T.filter(t => t.filter(i => rim.has(ids[i])).length >= 2);
  // The ring between the disc and the room can be joined in N ways. At every angle the two ways next to it both give the exact
  // flat slice. The sheet feels a mixture of them, and the shares change smoothly, so nothing jumps.
  let turning, angle = 0, k = 0;
  const joined = (a, k, w) => { const S = pack(new Map([...make([...nearT, ...ringT(k)], i => at(i, a))].filter(([, q]) => isRim(q)))); S.w = w; return S; };
  const setAngle = a => { angle = a; const u = a * N / 2 / Math.PI; k = Math.floor(u); const f = u - k, w = f * f * f * (10 - 15 * f + 6 * f * f); turning = [joined(a, k, 1 - w), joined(a, k + 1, w)]; };
  setAngle(0);
  const px = new Float64Array(n); for (const i of M.edge) px[ids[i]] = Math.sign(P[i][0]) * pull;
  const push = S => {
    const { a, l, b, k, w: share = 1 } = S; if (!share) return;
    for (let i = 0; i < l.length; i++) { const x = 3 * a[2 * i], y = 3 * a[2 * i + 1], r = p[y] - p[x], s = p[y + 1] - p[x + 1], t = p[y + 2] - p[x + 2], L = Math.sqrt(r * r + s * s + t * t) + 1e-12, g = share * ks * (L - l[i]) / L, c = share * rub, A = g * r + c * (v[y] - v[x]), B = g * s + c * (v[y + 1] - v[x + 1]), D = g * t + c * (v[y + 2] - v[x + 2]); f[x] += A; f[x + 1] += B; f[x + 2] += D; f[y] -= A; f[y + 1] -= B; f[y + 2] -= D; }
    for (let i = 0; i < b.length; i += 4) { const A = 3 * b[i], B = 3 * b[i + 1], Q = 3 * b[i + 2], R = 3 * b[i + 3], x = k[i], y = k[i + 1], z = k[i + 2], w = k[i + 3]; for (let e = 0; e < 3; e++) { const u = share * kb * (x * p[A + e] + y * p[B + e] + z * p[Q + e] + w * p[R + e]); f[A + e] -= u * x; f[B + e] -= u * y; f[Q + e] -= u * z; f[R + e] -= u * w; } }
  };
  const step = () => { f.fill(0); for (let i = 0; i < n; i++) f[3 * i] = px[i]; push(fixed); push(turning[0]); push(turning[1]); for (let i = 0; i < 3 * n; i++) { v[i] = damp * v[i] + dt * f[i]; p[i] += dt * v[i]; } };
  const measure = () => { let s = 0, m = 0, c = 0, be = 0; for (const S of [fixed, turning[turning[1].w > 0.5 ? 1 : 0]]) { for (let i = 0; i < S.l.length; i++) { const x = 3 * S.a[2 * i], y = 3 * S.a[2 * i + 1], q = Math.abs(Math.hypot(p[y] - p[x], p[y + 1] - p[x + 1], p[y + 2] - p[x + 2]) / S.l[i] - 1); s += q; c++; m = Math.max(m, q); } for (let i = 0; i < S.b.length; i += 4) for (let e = 0; e < 3; e++) { let u = 0; for (let j = 0; j < 4; j++) u += S.k[i + j] * p[3 * S.b[i + j] + e]; be += kb * u * u / 2; } } let sp = 0; for (const q of v) sp += q * q; return { stretch: s / c, most: m, bend: be, speed: Math.sqrt(sp / n) }; };
  return { p, v, n, ids, step, setAngle, measure, at, ringT, get angle() { return angle; }, get k() { return k; } };
};
if (typeof module != 'undefined') module.exports = Sim;
