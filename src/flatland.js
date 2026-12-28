// The 2D view: a room in the plane with two portals, blocks and balls, and the fingers on it. The field comes from plane.js.
//
// A body is given by the place x of its centre, its angle a and its corners. Its centre is always in the room. A point of it lies behind a portal if the
// straight way from the centre to the point goes through the opening. Then the point is really at the other portal.
const Flatland = (cv, P) => {
  const { add, sc, mul, con, dot, cr, rot, no, RIM, ROOM } = P,
    { abs, min, max, hypot, PI, sign } = Math,
    SUB = 8, // steps in one picture of 1/60 s, twice as many while a portal moves
    perp = (w, r) => [-w * r[1], w * r[0]],
    HUE = [
      [255, 190, 60],
      [236, 230, 210],
      [242, 92, 115],
      [115, 217, 158],
      [158, 122, 255],
      [77, 191, 255]
    ];
  const F = { t: 0, h: 0, G: [0, -9.8], g: [], bodies: [], arrows: true, rate: 1, scene: null };
  let ids = 0,
    field = null,
    hand = null, // the finger that holds something

    // ---- motion of the portals -------------------------------------------------------------------------------------------------
    // Both speed and acceleration change without jumps.
    smooth = q => ((q = max(0, min(1, q))), q * q * (3 - 2 * q)),
    PATHS = {
      // speeds up to 7 within 1.4 seconds, brakes within 0.4, waits and rises
      slam: p => {
        const t = (((p % 5) + 5) % 5) - 0.3,
          v = 7,
          T = 1.4,
          B = 0.4,
          way = q => ((q = max(0, min(1, q))), q * q * q * (1 - q / 2)),
          z = v * T * way(t / T) + v * B * (max(0, min(1, (t - T) / B)) - way((t - T) / B)),
          u = max(0, min(1, (t - 3) / 1.5));
        return [0, t < 3 ? -z : -((v * (T + B)) / 2) * (1 - u * u * u * (10 - 15 * u + 6 * u * u))];
      },
      // goes down at the speed 2 and stops within a tenth of a second
      halt: p => {
        const t = (((p % 6) + 6) % 6) - 0.3,
          v = 2,
          T = 0.5,
          way = q => ((q = max(0, min(1, q))), q * q * q * (1 - q / 2)),
          E = 1.72,
          B = 0.1,
          z = v * T * way(t / T) + v * max(0, min(E - T, t - T)) + v * B * (max(0, min(1, (t - E) / B)) - way((t - E) / B)),
          u = max(0, min(1, (t - 4) / 1.5)),
          end = v * (T / 2 + E - T + B / 2);
        return [0, t < 4 ? -z : -end * (1 - u * u * u * (10 - 15 * u + 6 * u * u))];
      }
    };
  const mouth = (c, turn = 0) => ({ c: c.slice(), e: rot(turn), V: [0, 0], a: [0, 0], home: c.slice(), path: null, pace: 1, p: 0, r: 1, on: true, held: false });
  const goal = (g, d = 0) => (g.path ? add(g.home, PATHS[g.path]((g.p + d) * g.pace)) : g.home);
  const moveMouth = (g, h) => {
    g.r += ((g.held ? 0 : 1) - g.r) * (1 - Math.exp(-h * 10));
    if (!g.held && g.r > 0.999) g.r = 1;
    if (g.held && g.r < 0.001) g.r = 0;
    g.p += h * g.r;
    const d = 1e-3,
      c = goal(g),
      p = goal(g, d),
      q = goal(g, -d),
      V = sc(add(p, q, -1), (0.5 / d) * g.r),
      a = sc(add(add(p, q), c, -2), (g.r * g.r) / d / d);
    if (g.on && !g.held) {
      g.c = c;
      g.V = V;
      g.a = a;
      return;
    }
    // a dragged portal follows the finger like a critically damped spring, and later returns to its path in the same way
    const w = 16;
    let A = add(add(add(sc(add(c, g.c, -1), w * w), add(V, g.V, -1), 2 * w), a), [0, 0]);
    const m = no(A);
    if (m > 90) A = sc(A, 90 / m);
    g.a = A;
    g.V = add(g.V, A, h);
    g.c = add(g.c, g.V, h);
    if (!g.held && no(add(c, g.c, -1)) < 2e-4 && no(add(V, g.V, -1)) < 5e-3) g.on = true;
  };

  // ---- ways through the portals -----------------------------------------------------------------------------------------------
  const local = (g, x) => mul(add(x, g.c, -1), con(g.e)),
    turnOf = k => mul(F.g[1 - k].e, con(F.g[k].e)),
    through = (k, x) => add(F.g[1 - k].c, mul(turnOf(k), add(x, F.g[k].c, -1))),
    throughV = (k, v) => add(F.g[1 - k].V, mul(turnOf(k), add(v, F.g[k].V, -1)));
  // The portal that the straight way from o to p goes through, or -1
  const door = (o, p) => {
    let k = -1,
      m = 9;
    for (let i = 0; i < 2; i++) {
      const g = F.g[i],
        a = local(g, o),
        b = local(g, p);
      if (!P.crosses(a, b, F.h)) continue;
      const d = no(a);
      if (d < m) {
        m = d;
        k = i;
      }
    }
    return k;
  };
  const from = (b, p) => (b.foot == null ? b.x : [p[0], b.foot]); // a column begins at the floor
  // The foot of a column stays on the floor even when a bulging opening reaches below it.
  const doorOf = (b, p) => {
    if (b.foot == null) return door(b.x, p);
    const o = from(b, p);
    return F.g.findIndex(g => {
      const a = local(g, p);
      return P.crosses(local(g, o), a, 0) != P.between(a, F.h);
    });
  };
  const really = (b, p) => {
    const k = doorOf(b, p);
    return [k < 0 ? p : through(k, p), k];
  };

  // ---- bodies -----------------------------------------------------------------------------------------------------------------
  const area = L => {
    let s = 0;
    L.forEach((p, i) => (s += cr(p, L[(i + 1) % L.length])));
    return s / 2;
  };
  const middle = L => {
    let c = [0, 0];
    L.forEach((p, i) => {
      const q = L[(i + 1) % L.length];
      c = add(c, add(p, q), cr(p, q));
    });
    return sc(c, 1 / 6 / area(L));
  };
  const cut = (L, n, d) => {
    // the part of the polygon with n.p > d
    const o = [];
    L.forEach((p, i) => {
      const q = L[(i + 1) % L.length],
        s = dot(n, p) - d,
        t = dot(n, q) - d;
      if (s >= 0) o.push(p);
      if (s >= 0 != t >= 0) o.push(add(p, add(q, p, -1), s / (s - t)));
    });
    return o;
  };
  // Gives a body its mass and the places where the field acts on it: the middles of a net of small pieces
  const weigh = b => {
    const L = b.pts || Array.from({ length: 24 }, (_, i) => sc(rot((i * PI) / 12), b.r)),
      lo = [0, 1].map(i => min(...L.map(p => p[i]))),
      hi = [0, 1].map(i => max(...L.map(p => p[i]))),
      n = 4;
    b.q = [];
    b.m = b.J = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const at = (d, i) => lo[d] + ((hi[d] - lo[d]) * i) / n;
        let S = cut(L, [1, 0], at(0, i));
        for (const [u, d] of [
          [[-1, 0], -at(0, i + 1)],
          [[0, 1], at(1, j)],
          [[0, -1], -at(1, j + 1)]
        ])
          S = S.length ? cut(S, u, d) : S;
        if (S.length < 3) continue;
        const m = area(S);
        if (m < 1e-9) continue;
        const c = middle(S);
        b.q.push([c, m]);
        b.m += m;
        b.J += m * (dot(c, c) + m / 6);
      }
    b.R = max(...L.map(no));
    if (b.fixed) b.im = b.iJ = 0;
    else {
      b.im = 1 / b.m;
      b.iJ = 1 / b.J;
    }
    return b;
  };
  const body = o => {
    const b = weigh({ id: ++ids, a: 0, v: [0, 0], w: 0, hue: 0, r: 0, trail: [], touch: [], size: 0, ...o, x: o.x.slice() });
    F.bodies.push(b);
    return b;
  };
  const box = (w, h) => [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h]
  ];
  const TOYS = {
    ball: x => body({ kind: 'ball', x, r: 0.24, hue: 0 }),
    cube: x => body({ kind: 'cube', x, pts: box(0.3, 0.3), hue: 2 }),
    domino: x => body({ kind: 'domino', x, pts: box(0.12, 0.42), hue: 3 })
  };
  const column = (x, w, top) =>
    body({
      kind: 'column',
      x: [x, (top - ROOM[1]) / 2],
      pts: box(w, (top + ROOM[1]) / 2),
      fixed: true,
      foot: -ROOM[1] - 1e-4
    });
  // A body as seen through portal k, or as it is for k = -1
  const image = (b, k) => {
    if (k < 0) return { b, k, x: b.x, e: rot(b.a), T: [1, 0] };
    const T = turnOf(k);
    return { b, k, x: through(k, b.x), e: mul(T, rot(b.a)), T };
  };
  const corners = q => q.b.pts.map(p => add(q.x, mul(q.e, p)));
  const speedAt = (q, p) => {
    // velocity of the point p of an image
    const b = q.b,
      v = q.k < 0 ? b.v : throughV(q.k, b.v);
    return add(v, perp(b.w, add(p, q.x, -1)));
  };

  // ---- contacts ---------------------------------------------------------------------------------------------------------------
  let C = [];
  const NEAR = 0.012;
  // n points from the first body to the second, d is the overlap. Instead of a second body there can be something with the velocity u.
  const touch = (p, n, d, A, B, u) => {
    const ra = add(p, A.x, -1),
      rb = B && add(p, B.x, -1),
      t = [-n[1], n[0]],
      mass = n => 1 / (A.b.im + A.b.iJ * cr(ra, n) ** 2 + (B ? B.b.im + B.b.iJ * cr(rb, n) ** 2 : 0));
    const c = { p, n, t, d, A, B, u, ra, rb, mn: mass(n), mt: mass(t), jn: 0, jt: 0 };
    c.v0 = dot(n, slip(c));
    C.push(c);
  };
  const slip = c => add(c.B ? speedAt(c.B, c.p) : c.u, speedAt(c.A, c.p), -1);
  const push = (c, j) => {
    const { A, B, ra, rb } = c;
    A.b.v = add(A.b.v, mul(j, con(A.T)), -A.b.im);
    A.b.w -= A.b.iJ * cr(ra, j);
    if (B) {
      B.b.v = add(B.b.v, mul(j, con(B.T)), B.b.im);
      B.b.w += B.b.iJ * cr(rb, j);
    }
  };
  const relax = (h, bias) => {
    for (const c of C) {
      // apart or overlapping: the wanted speed
      let want = c.d < 0 ? c.d / h : bias ? min(3, (0.2 / h) * max(0, c.d - 0.003)) : 0;
      if (!bias && c.jn > 0 && c.v0 < -0.7) want = max(want, -0.25 * c.v0);
      let j = (want - dot(c.n, slip(c))) * c.mn,
        s = max(0, c.jn + j);
      j = s - c.jn;
      c.jn = s;
      push(c, sc(c.n, j));
      j = -dot(c.t, slip(c)) * c.mt;
      s = max(-0.5 * c.jn, min(0.5 * c.jn, c.jt + j));
      j = s - c.jt;
      c.jt = s;
      push(c, sc(c.t, j));
    }
  };
  // The nearest point of a polygon's edge: place, outward normal, and distance (negative inside)
  const nearest = (L, x) => {
    let inside = true,
      best = null,
      deep = null;
    L.forEach((p, i) => {
      const e = add(L[(i + 1) % L.length], p, -1),
        l = no(e),
        n = [e[1] / l, -e[0] / l],
        q = add(x, p, -1),
        s = dot(n, q),
        u = max(0, min(1, dot(q, e) / l / l)),
        y = add(p, e, u),
        d = no(add(x, y, -1));
      if (s > 0) inside = false;
      if (!deep || s > deep.d) deep = { p: add(x, n, -s), n, d: s };
      if (!best || d < best.d) best = { p: y, d, n: d > 1e-9 ? sc(add(x, y, -1), 1 / d) : n };
    });
    return inside ? deep : best;
  };
  const meet = (A, B) => {
    // contacts of two images, as [place, normal from A to B, overlap]
    if (A.b.r && B.b.r) {
      const e = add(B.x, A.x, -1),
        l = no(e);
      return l < A.b.r + B.b.r + NEAR && l > 1e-9 ? [[add(A.x, e, A.b.r / l), sc(e, 1 / l), A.b.r + B.b.r - l]] : [];
    }
    if (A.b.r) return meet(B, A).map(([p, n, d]) => [p, sc(n, -1), d]);
    const L = corners(A);
    if (B.b.r) {
      const q = nearest(L, B.x);
      return q.d < B.b.r + NEAR ? [[q.p, q.n, B.b.r - q.d]] : [];
    }
    const K = corners(B);
    let best = null;
    for (const [X, Y, s] of [
      [L, K, 1],
      [K, L, -1]
    ])
      X.forEach((p, i) => {
        const e = add(X[(i + 1) % X.length], p, -1),
          l = no(e),
          n = [e[1] / l, -e[0] / l],
          d = min(...Y.map(q => dot(n, add(q, p, -1))));
        if (!best || d > best.d + 1e-4) best = { d, n, s, p, e, l, Y };
      });
    if (best.d > NEAR) return [];
    // the side of the other polygon that faces this one, cut to the length of the side
    const { n, s, p, e, l, Y } = best;
    let side = null,
      m = 9;
    Y.forEach((q, i) => {
      const f = add(Y[(i + 1) % Y.length], q, -1),
        c = (f[1] * n[0] - f[0] * n[1]) / no(f);
      if (c < m) {
        m = c;
        side = [q, add(q, f)];
      }
    });
    const u = sc(e, 1 / l),
      at = side.map(q => dot(u, add(q, p, -1))),
      lo = max(0, min(...at)),
      hi = min(l, max(...at));
    const out = [];
    for (const x of hi - lo > 1e-6 ? [lo, hi] : [(lo + hi) / 2]) {
      const f = abs(at[1] - at[0]) < 1e-9 ? 0 : (x - at[0]) / (at[1] - at[0]),
        q = add(side[0], add(side[1], side[0], -1), f),
        d = dot(n, add(q, p, -1));
      if (d < NEAR) out.push([q, sc(n, s), -d]);
    }
    return out;
  };
  const same = (A, B, p) => {
    // whether the point p is the same place for both bodies
    const [x] = really(A.b, p),
      [y] = really(B.b, B.k < 0 ? p : through(1 - B.k, p));
    return no(add(x, y, -1)) < 0.03;
  };
  const ends = () => F.g.flatMap((g, k) => [-1, 1].map(s => ({ q: add(g.c, g.e, s), g, k, s })));
  const contacts = () => {
    C = [];
    const L = F.bodies,
      E = ends();
    L.forEach((b, i) => {
      if (b.gone) return;
      const A = image(b, -1);
      for (let j = i + 1; j < L.length; j++) {
        const o = L[j];
        if (o.gone || (b.fixed && o.fixed)) continue;
        for (let k = -1; k < 2; k++) {
          const B = image(o, k);
          if (no(add(A.x, B.x, -1)) > b.R + o.R + NEAR) continue;
          for (const [p, n, d] of meet(A, B)) if (same(A, B, add(p, n, -d / 2))) touch(p, n, d, A, B);
        }
      }
      if (b.fixed) return;
      // the ends of the openings are round. A body goes around them, also partly on one side and partly on the other
      const K = b.pts && corners(A);
      for (const { q, g } of E) {
        if (no(add(q, b.x, -1)) > b.R + RIM + NEAR) continue;
        let p, n, d;
        if (K) ({ p, n, d } = nearest(K, q));
        else {
          const e = add(q, b.x, -1),
            l = no(e) || 1e-9;
          n = sc(e, 1 / l);
          d = l - b.r;
          p = add(b.x, n, b.r);
        }
        if (d < RIM + NEAR) touch(p, n, RIM - d, A, null, g.V);
      }
      // the walls, also where a body reaches them through a portal
      for (let k = -1; k < 2; k++) {
        const T = k < 0 ? [1, 0] : turnOf(k),
          x = k < 0 ? b.x : through(k, b.x);
        if (k >= 0 && no(add(b.x, F.g[k].c, -1)) > b.R + 1.1) continue;
        for (const [i, s] of [
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1]
        ]) {
          if (s * x[i] + b.R < ROOM[i] - NEAR) continue;
          const n = [0, 0];
          n[i] = s;
          const Q = K ? K.map(p => (k < 0 ? p : through(k, p))) : [add(x, n, b.r)];
          for (const p of Q) {
            const d = s * p[i] - ROOM[i];
            if (d < -NEAR || d > 1) continue;
            const y = k < 0 ? p : through(1 - k, p);
            if (door(b.x, y) != k) continue;
            touch(y, mul(n, con(T)), d, A, null, k < 0 ? [0, 0] : throughV(1 - k, [0, 0]));
          }
        }
      }
    });
  };

  // ---- cutting ----------------------------------------------------------------------------------------------------------------
  // The end of an opening pushes a body away. If the body is held from behind, the end goes into it and cuts it in two, along the way that the end
  // has gone since it touched the body.
  const cuts = () => {
    if (F.g.every(g => !no(g.V)) && !hand) return;
    const E = ends();
    for (const b of F.bodies.slice()) {
      if (b.fixed || b.gone) continue;
      E.forEach(({ q }, i) => {
        if (b.gone) return;
        const y = mul(add(q, b.x, -1), rot(-b.a));
        if (no(y) > b.R + RIM) return void (b.touch[i] = null);
        const L = b.pts || Array.from({ length: 28 }, (_, i) => sc(rot((i * PI) / 14), b.r)),
          d = nearest(L, y).d;
        if (d > RIM + 0.02) return void (b.touch[i] = null);
        if (!b.touch[i]) return void (b.touch[i] = { y, v: b.v, w: b.w, u: mul(add(F.g[i >> 1].V, b.v, -1), rot(-b.a)) });
        // the way of the end through the body
        const u = b.touch[i].u,
          l = no(u);
        if (l < 0.05) return;
        // something fixed behind the body holds it
        const f = sc(mul(rot(b.a), u), 1 / l),
          held = C.some(c => c.d > 0.012 && ((c.A.b === b && (!c.B ? c.u !== F.g[i >> 1].V : c.B.b.fixed) && dot(c.n, f) > 0.5) || (c.B && c.B.b === b && c.A.b.fixed && dot(c.n, f) < -0.5)));
        if (!held && d > 0.35 * RIM) return;
        const n = [-u[1] / l, u[0] / l],
          s = dot(n, y),
          H = [cut(L, n, s + RIM), cut(L, sc(n, -1), -s + RIM)],
          S = H.map(p => (p.length > 2 ? area(p) : 0));
        if (min(...S) < 0.08 * (S[0] + S[1])) return;
        b.gone = true;
        b.size = 0;
        const { v, w } = b.touch[i];
        for (const p of H) {
          const c = middle(p),
            r = mul(rot(b.a), c),
            o = body({ kind: b.kind, hue: b.hue, x: add(b.x, r), a: b.a, v: add(v, perp(w, r)), w, pts: p.map(x => add(x, c, -1)), size: 1, src: b.src });
          const k = door(b.x, o.x);
          if (k >= 0) pass(o, k);
        }
        if (hand && hand.b === b) hand = null;
        F.onhit?.(4, 0.2);
      });
    }
    F.bodies = F.bodies.filter(b => !b.gone || b.size > 0.03);
  };
  const pass = (b, k) => {
    b.v = throughV(k, b.v);
    b.x = through(k, b.x);
    b.a += Math.atan2(...turnOf(k).slice().reverse());
    b.touch = [];
    b.trail.push(null);
  };

  // ---- steps ------------------------------------------------------------------------------------------------------------------
  const solve = () => (field = P.solve(F.g, F.h, F.G));
  const step = h => {
    const before = F.g.map(g => g.c),
      V0 = F.g.map(g => g.V);
    for (const g of F.g) moveMouth(g, h);
    // The field in the middle of the step. The accelerations are exactly those that change the velocities of the portals in this step.
    const now = F.g.map(({ c, V, a }) => ({ c, V, a }));
    if (F.g.some((g, k) => no(add(g.c, before[k], -1)) + no(g.V) + no(V0[k]) > 0))
      F.g.forEach((g, k) => {
        g.a = sc(add(g.V, V0[k], -1), 1 / h);
        g.V = sc(add(g.V, V0[k]), 0.5);
        g.c = sc(add(g.c, before[k]), 0.5);
      });
    solve();
    for (const b of F.bodies) {
      if (b.fixed || b.gone) continue;
      let v = [0, 0],
        w = 0;
      const e = rot(b.a);
      for (const [q, m] of b.q) {
        const r = mul(e, q),
          [p, k] = really(b, add(b.x, r));
        let f = P.at(field, p);
        // beyond a portal the acceleration relative to the portal is the same
        if (k >= 0) f = add(mul(add(f, F.g[1 - k].a, -1), con(turnOf(k))), F.g[k].a);
        const l = no(f);
        if (l > 400) f = sc(f, 400 / l);
        v = add(v, f, m);
        w += m * cr(r, f);
      }
      b.v = add(b.v, v, h * b.im);
      b.w += w * h * b.iJ;
      if (hand && hand.b === b) pull(h);
    }
    F.g.forEach((g, k) => Object.assign(g, now[k]));
    contacts();
    for (let i = 0; i < 6; i++) relax(h, true);
    F.bodies.forEach((b, i) => {
      if (b.fixed || b.gone) return;
      const x = b.x;
      b.x = add(b.x, b.v, h);
      b.a += b.w * h;
      for (const k of [0, 1]) {
        const g = F.g[k],
          a = mul(add(x, before[k], -1), con(g.e)),
          c = local(g, b.x);
        if (P.crosses(a, c, F.h)) {
          pass(b, k);
          break;
        }
      }
    });
    for (let i = 0; i < 2; i++) relax(h, false);
    for (const c of C) if (c.jn > 0 && c.v0 < -0.7 && !c.told) F.onhit?.(-c.v0, c.A.b.R);
    cuts();
    F.t += h;
  };
  // The finger pulls the point that it holds. It can also pull through a portal: the nearer of the finger and its images counts.
  const pull = h => {
    const b = hand.b,
      r = mul(rot(b.a), hand.y),
      p = add(b.x, r),
      [q, k] = really(b, p);
    let best = null;
    for (const i of [-1, 0, 1]) {
      const x = i < 0 ? hand.at : through(i, hand.at),
        d = no(add(x, q, -1));
      if (!best || d < best.d * (i < 0 ? 1.5 : 1)) if (!best || d < best.d) best = { x, d };
    }
    let to = best.x;
    if (k >= 0) to = through(1 - k, to);
    let want = sc(add(to, p, -1), 20);
    const l = no(want);
    if (l > 25) want = sc(want, 25 / l);
    const dv = add(want, add(b.v, perp(b.w, r)), -1),
      a = b.im + b.iJ * r[1] * r[1],
      d = b.im + b.iJ * r[0] * r[0],
      o = -b.iJ * r[0] * r[1],
      det = a * d - o * o;
    let j = sc([(d * dv[0] - o * dv[1]) / det, (a * dv[1] - o * dv[0]) / det], 0.3);
    const top = b.m * 350 * h,
      n = no(j);
    if (n > top) j = sc(j, top / n);
    b.v = add(b.v, j, b.im);
    b.w = (b.w + b.iJ * cr(r, j)) * 0.985;
  };
  const cycle = () => {
    // blocks that come again with every round of a portal
    for (const s of F.sources) {
      const g = s.lead == null ? null : F.g[s.lead],
        n = Math.floor((g ? g.p * g.pace : F.t) / s.every);
      if (n == s.n) continue;
      s.n = n;
      const mine = F.bodies.filter(b => b.src === s.id);
      if (s.keep) for (const b of mine.slice(0, max(0, mine.length + 1 - s.keep))) b.gone = true;
      const b = TOYS[s.kind](s.x);
      b.src = s.id;
      if (s.hue != null) b.hue = s.hue;
      if (s.v) b.v = s.v.slice();
    }
  };
  F.step = T => {
    const n = max(1, Math.ceil(T * 60 * SUB * (F.g.some(g => no(g.V) > 0.01) ? 2 : 1) - 1e-6));
    cycle();
    for (let i = 0; i < n; i++) step(T / n);
    for (const b of F.bodies) {
      b.size += ((b.gone ? 0 : 1) - b.size) * (1 - Math.exp(-T * 14));
      if (!b.fixed) b.trail.push([...b.x, F.t]);
      while (b.trail.length && (!b.trail[0] || F.t - b.trail[0][2] > 0.55)) b.trail.shift();
      if (!b.x.every(Number.isFinite) || abs(b.x[0]) > 9 || abs(b.x[1]) > 9) b.gone = true;
    }
    F.bodies = F.bodies.filter(b => !b.gone || b.size > 0.03);
  };

  // ---- scenes -----------------------------------------------------------------------------------------------------------------
  const UP = 0,
    pedestal = (x, pace, orange = x) => () => {
      F.g = [mouth([orange, 2.1], UP), mouth([0.1, -2.4], -PI / 4)];
      F.g[0].path = 'slam';
      F.g[0].pace = pace;
      column(x, 0.4, -2.8);
      F.sources = [{ id: 'a', every: 5, lead: 0, kind: 'cube', x: [x, -2.499], keep: 1 }];
    };
  F.scenes = [
    { id: 'fast', name: 'Fast portal', say: 'The orange portal slams down over a block on a pedestal. The block flies out of the blue portal.', set: pedestal(-2.6, 1) },
    { id: 'slow', name: 'Slow portal', say: 'The same block and the same way, but the portal is slower. The block only plops out of the blue portal.', set: pedestal(-2.6, 0.4) },
    { id: 'cut', name: 'Cut in two', say: 'The end of the opening comes down on the middle of the block. The pedestal holds the block, so it is cut in two.', set: pedestal(-2.3, 1, -3.3) },
    {
      id: 'half',
      name: 'Stopped halfway',
      say: 'There is no gravity. The orange portal stops when half of the block has gone through.',
      set: () => {
        F.G = [0, 0];
        F.g = [mouth([-2.2, 1.6], UP), mouth([2, -2.2], UP)];
        F.g[0].path = 'halt';
        F.sources = [{ id: 'a', every: 6, lead: 0, kind: 'cube', x: [-2.2, 1.6 - 2.7], keep: 1 }];
      }
    },
    {
      id: 'endless',
      name: 'Endless fall',
      say: 'What falls into the orange portal comes out of the blue one above it. Between the portals gravity is weak.',
      set: () => {
        F.g = [mouth([0, -1.7], UP), mouth([0, 1.7], UP)];
        TOYS.ball([0, 0.4]);
        TOYS.cube([0, -0.9]);
      }
    },
    {
      id: 'beside',
      name: 'Side by side',
      say: 'What falls into one portal comes out of the other one upwards, and falls back.',
      set: () => {
        F.g = [mouth([-2, -1.4], UP), mouth([2, -1.4], PI)];
        TOYS.ball([-2, 2.4]);
      }
    },
    {
      id: 'wall',
      name: 'Out of the wall',
      say: 'Balls fall into the orange portal in the floor and come out of the blue portal sideways.',
      set: () => {
        F.g = [mouth([2.2, -3.4], UP), mouth([-3.4, 0.6], PI / 2)];
        F.sources = [{ id: 'a', every: 0.9, kind: 'ball', x: [2.2, 3.4], keep: 8 }];
      }
    },
    {
      id: 'free',
      name: 'Empty room',
      say: '',
      set: () => {
        F.g = [mouth([-1.8, -1.6], UP), mouth([1.8, 1.2], -PI / 4)];
      }
    }
  ];
  F.load = id => {
    const s = F.scenes.find(s => s.id == id) || F.scenes[0];
    F.scene = s;
    F.t = 0;
    F.G = [0, -9.8];
    F.bodies = [];
    F.sources = [];
    hand = null;
    s.set();
    for (const g of F.g) g.c = goal(g).slice();
    if (F.weight != null && no(F.G)) F.G = [0, -F.weight];
    cycle();
    for (const b of F.bodies) b.size = 1;
    solve();
  };

  // ---- picture ----------------------------------------------------------------------------------------------------------------
  const pen = cv.getContext('2d'),
    heat = document.createElement('canvas'),
    hot = heat.getContext('2d'),
    INK = ['#ff8a1f', '#4b9dff'],
    css = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join()},${a})`;
  let s = 1,
    ox = 0,
    oy = 0,
    fine = 150, // pieces of colour across the room
    paint = null,
    colours = new Uint32Array(1024);
  const at = p => [ox + p[0] * s, oy - p[1] * s],
    spot = (X, Y) => [(X - ox) / s, (oy - Y) / s];
  F.spot = spot;
  // Dark where the pull is as in a room without portals, orange where it is stronger, blue where weaker. Every doubling is one more step.
  const steps = m => (no(F.G) ? Math.log2(max(0.03, m) / no(F.G)) : Math.log2(1 + m));
  {
    const DARK = [13, 20, 25],
      MORE = [DARK, [66, 42, 30], [124, 64, 30], [182, 95, 36], [230, 142, 66], [250, 190, 120]],
      LESS = [DARK, [16, 46, 65], [22, 74, 104], [34, 108, 144], [60, 140, 176]];
    for (let i = 0; i < 1024; i++) {
      const q = (i - 512) / 100,
        L = q < 0 ? LESS : MORE,
        a = min(abs(q), L.length - 1.001),
        k = Math.floor(a),
        c = L[k].map((v, d) => v + (L[k + 1][d] - v) * (a - k));
      colours[i] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    }
  }
  const tint = m => {
    const q = max(-1, min(1, steps(m) / 1.5)),
      c = q < 0 ? [128, 209, 255] : [255, 178, 102];
    return [245, 237, 222].map((v, k) => v + (c[k] - v) * abs(q));
  };
  const drawField = () => {
    const t0 = performance.now(),
      w = Math.round(fine),
      h = Math.round((fine * ROOM[1]) / ROOM[0]);
    if (heat.width != w || heat.height != h) {
      heat.width = w;
      heat.height = h;
      paint = hot.createImageData(w, h);
    }
    const D = new Uint32Array(paint.data.buffer),
      G = no(F.G),
      f = field;
    for (let j = 0, i = 0; j < h; j++) {
      const y = ROOM[1] - ((j + 0.5) * 2 * ROOM[1]) / h;
      for (let k = 0; k < w; k++, i++) {
        P.pullAt(f, ((k + 0.5) * 2 * ROOM[0]) / w - ROOM[0], y);
        const [ax, ay] = P.get(),
          m = Math.sqrt(ax * ax + ay * ay);
        D[i] = colours[max(0, min(1023, (512 + 100 * (G ? Math.log2(max(0.03, m) / G) : Math.log2(1 + m))) | 0))];
      }
    }
    hot.putImageData(paint, 0, 0);
    const ms = performance.now() - t0;
    // as fine as the device can do in about 7 ms
    fine = max(90, min(420, fine * (1 + 0.1 * (Math.sqrt(7 / max(0.5, ms)) - 1))));
    const [x0, y0] = at([-ROOM[0], ROOM[1]]);
    pen.imageSmoothingEnabled = true;
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(heat, x0, y0, 2 * ROOM[0] * s, 2 * ROOM[1] * s);
    // darts, sharp at the end that they point to, faint where the pull is as in a room without portals
    const nx = Math.floor((2 * ROOM[0] * s) / max(17, min(30, 0.34 * s))),
      ny = Math.round((nx * ROOM[1]) / ROOM[0]),
      E = ends(),
      gap = (2 * ROOM[0]) / nx;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = [(i + 0.5) * gap - ROOM[0], ROOM[1] - ((j + 0.5) * 2 * ROOM[1]) / ny],
          near = min(...E.map(e => no(add(e.q, x, -1)))),
          clear = max(0, min(1, (near - 0.12) / 0.35));
        if (!clear) continue;
        const g = P.at(f, x),
          m = no(g),
          odd = min(1, no(add(g, F.G, -1)) / (G ? 0.5 * G : 1.5)),
          [a, b] = at(x);
        if (m < 0.05) {
          pen.fillStyle = '#f4eedd30';
          pen.fillRect(a - 1, b - 1, 2, 2);
          continue;
        }
        const l = gap * s * min(1.25, 0.3 + 0.5 * Math.log2(1 + m / (G || 3))),
          u = g[0] / m,
          v = -g[1] / m,
          r = gap * s * 0.1 * (0.75 + 0.5 * odd),
          ex = a - (u * l) / 2,
          ey = b - (v * l) / 2;
        pen.fillStyle = css(tint(m), clear * (0.2 + 0.7 * odd));
        pen.beginPath();
        pen.moveTo(a + (u * l) / 2, b + (v * l) / 2);
        pen.lineTo(ex - v * r, ey + u * r);
        pen.arc(ex, ey, r, Math.atan2(u, -v), Math.atan2(-u, v));
        pen.fill();
      }
  };
  // The opening as a line of points
  const opening = (g, n = 32) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const q = (2 * i) / n - 1;
      if (abs(F.h) < 1e-9) return add(g.c, g.e, q);
      const f = 2 * Math.atan(F.h),
        R = 1 / Math.sin(f);
      return add(g.c, mul(g.e, [R * Math.sin(f * q), R * (Math.cos(f * q) - Math.cos(f))]));
    });
  // The places that a body reaches only through the opening k: its shadow, seen from the start of the ways
  const shadow = (b, k) => {
    const L = opening(F.g[k]),
      far = p => (b.foot == null ? add(p, add(p, b.x, -1), 30 / max(1e-6, no(add(p, b.x, -1)))) : [p[0], 30]);
    return [...L, far(L[L.length - 1]), far(L[Math.floor(L.length / 2)]), far(L[0])];
  };
  const trace = (L, q) => {
    L.forEach((p, i) => (i ? q.lineTo(...at(p)) : q.moveTo(...at(p))));
    q.closePath();
  };
  const shape = q => {
    const o = new Path2D();
    if (q.b.r) o.arc(...at(q.x), q.b.r * s, 0, 7);
    else trace(corners(q), o);
    return o;
  };
  const drawBody = b => {
    const c = HUE[b.hue % HUE.length],
      L = b.pts ? corners(image(b, -1)) : Array.from({ length: 16 }, (_, i) => add(b.x, rot((i * PI) / 8), b.r)),
      parts = [0, 1].filter(k => L.some(p => doorOf(b, p) == k));
    const show = (q, clip, rule) => {
      pen.save();
      if (clip) pen.clip(clip, rule);
      pen.globalAlpha = b.gone ? b.size : 1;
      const o = shape(q);
      pen.fillStyle = b.fixed ? '#3c4a50' : css(sc3(c, 0.68));
      pen.fill(o);
      pen.strokeStyle = b.fixed ? '#93a3a8' : css(c);
      pen.lineWidth = b.fixed ? 1.5 : 0.06 * s;
      pen.save();
      pen.clip(o);
      pen.lineWidth *= 2;
      pen.stroke(o);
      pen.restore();
      if (b.r) {
        pen.beginPath();
        pen.moveTo(...at(q.x));
        pen.lineTo(...at(add(q.x, q.e, b.r * 0.8)));
        pen.lineWidth = 0.05 * s;
        pen.stroke();
      }
      pen.restore();
    };
    const all = new Path2D();
    all.rect(-1e4, -1e4, 3e4, 3e4);
    for (const k of parts) trace(shadow(b, k), all);
    show(image(b, -1), parts.length ? all : null, 'evenodd');
    for (const k of parts) {
      const o = new Path2D();
      trace(
        shadow(b, k).map(p => through(k, p)),
        o
      );
      show(image(b, k), o);
    }
  };
  const sc3 = (c, k) => c.map(v => v * k);
  F.draw = pointer => {
    const w = innerWidth,
      h = innerHeight,
      r = min(2, devicePixelRatio || 1),
      wide = w > 820;
    if (cv.width != Math.round(w * r) || cv.height != Math.round(h * r)) {
      cv.width = Math.round(w * r);
      cv.height = Math.round(h * r);
    }
    const top = F.bare ? 8 : wide ? 92 : 110,
      low = F.bare ? 8 : wide ? 84 : 92,
      left = 8;
    s = min((w - left - 8) / (2 * ROOM[0]), (h - top - low) / (2 * ROOM[1]));
    ox = left + (w - left - 8) / 2;
    oy = top + (h - top - low) / 2;
    pen.setTransform(r, 0, 0, r, 0, 0);
    pen.fillStyle = '#0b1113';
    pen.fillRect(0, 0, w, h);
    const [x0, y0] = at([-ROOM[0], ROOM[1]]);
    pen.save();
    pen.beginPath();
    pen.rect(x0, y0, 2 * ROOM[0] * s, 2 * ROOM[1] * s);
    pen.clip();
    if (F.arrows) drawField();
    else {
      pen.fillStyle = '#10191e';
      pen.fillRect(x0, y0, 2 * ROOM[0] * s, 2 * ROOM[1] * s);
    }
    pen.lineCap = pen.lineJoin = 'round';
    for (const b of F.bodies) {
      const L = b.trail;
      for (let i = 1; i < L.length; i++) {
        if (!L[i] || !L[i - 1]) continue;
        pen.strokeStyle = css(HUE[b.hue % HUE.length], 0.4 * max(0, 1 - (F.t - L[i][2]) / 0.55));
        pen.lineWidth = 0.09 * s;
        pen.beginPath();
        pen.moveTo(...at(L[i - 1]));
        pen.lineTo(...at(L[i]));
        pen.stroke();
      }
    }
    for (const b of F.bodies) if (b.fixed) drawBody(b);
    for (const b of F.bodies) if (!b.fixed) drawBody(b);
    F.g.forEach((g, k) => {
      const L = opening(g),
        line = (c, w) => {
          pen.strokeStyle = c;
          pen.lineWidth = w;
          pen.beginPath();
          L.forEach((p, i) => (i ? pen.lineTo(...at(p)) : pen.moveTo(...at(p))));
          pen.stroke();
        };
      line(INK[k] + '40', 0.14 * s);
      line(INK[k], 0.06 * s);
      pen.fillStyle = INK[k];
      for (const e of [-1, 1]) {
        pen.beginPath();
        pen.arc(...at(add(g.c, g.e, e)), RIM * s, 0, 7);
        pen.fill();
      }
    });
    pen.restore();
    pen.strokeStyle = '#a9b0ac';
    pen.lineWidth = 1.5;
    pen.strokeRect(x0, y0, 2 * ROOM[0] * s, 2 * ROOM[1] * s);
    if (pointer && F.arrows && !hand) {
      const p = spot(...pointer);
      if (abs(p[0]) < ROOM[0] && abs(p[1]) < ROOM[1]) {
        const t = 'acceleration ' + no(P.at(field, p)).toFixed(1);
        pen.font = '600 13px Inter, system-ui, sans-serif';
        pen.textAlign = 'center';
        pen.lineWidth = 4;
        pen.strokeStyle = '#0b1113';
        pen.strokeText(t, pointer[0], pointer[1] - 18);
        pen.fillStyle = '#f4eedd';
        pen.fillText(t, pointer[0], pointer[1] - 18);
      }
    }
  };

  // ---- fingers ----------------------------------------------------------------------------------------------------------------
  const bodyAt = (p, slack) => {
    let best = null;
    for (const b of F.bodies) {
      if (b.fixed || b.gone) continue;
      for (const k of [-1, 0, 1]) {
        const x = k < 0 ? p : through(1 - k, p); // the place on the body, if its part beyond portal k is meant
        if (no(add(x, b.x, -1)) > b.R + slack) continue;
        const d = b.r ? no(add(x, b.x, -1)) - b.r : nearest(corners(image(b, -1)), x).d;
        if (d > slack || door(b.x, x) != k) continue;
        if (!best || d < best.d) best = { d, b, y: mul(add(x, b.x, -1), rot(-b.a)) };
      }
    }
    return best;
  };
  const portalAt = (p, slack) => {
    let best = null;
    F.g.forEach((g, k) => {
      const L = opening(g, 24),
        d = min(...L.map(q => no(add(q, p, -1))));
      if (d < slack && (!best || d < best.d)) best = { d, k };
    });
    return best;
  };
  const inside = (g, p) => [0, 1].map(i => max(-ROOM[i] + RIM + abs(g.e[i]), min(ROOM[i] - RIM - abs(g.e[i]), p[i])));
  // A press. Returns whether something was taken.
  F.down = (X, Y, touchy) => {
    const p = spot(X, Y),
      slack = (touchy ? 20 : 8) / s,
      b = bodyAt(p, 0.02),
      m = portalAt(p, slack),
      c = !b && !m && bodyAt(p, slack);
    if (b && !(m && m.d < 0.1) || c) {
      const q = b || c;
      hand = { b: q.b, y: q.y, at: p };
      return true;
    }
    if (m) {
      const g = F.g[m.k];
      // from now on the path starts from where the finger puts the portal
      hand = { k: m.k, off: add(g.home, p, -1) };
      g.held = true;
      g.on = false;
      return true;
    }
    return false;
  };
  F.over = (X, Y) => !!(bodyAt(spot(X, Y), 0.02) || portalAt(spot(X, Y), 8 / s));
  F.refresh = solve;
  F.move = (X, Y, still) => {
    if (!hand) return;
    const p = spot(X, Y);
    if (still && hand.b) {
      // while time stands still the body moves at once
      const b = hand.b,
        x = add(p, mul(rot(b.a), hand.y), -1);
      if (door(b.x, x) < 0) b.x = x.map((v, i) => max(-ROOM[i] + b.R, min(ROOM[i] - b.R, v)));
      b.v = [0, 0];
      b.trail = [];
    }
    if (hand.b) hand.at = [0, 1].map(i => max(-ROOM[i], min(ROOM[i], p[i])));
    else {
      const g = F.g[hand.k],
        way = add(goal(g), g.home, -1);
      g.home = add(inside(g, add(add(p, hand.off), way)), way, -1);
      if (still) {
        g.c = goal(g).slice();
        g.V = g.a = [0, 0];
        solve();
      }
    }
  };
  F.up = () => {
    if (hand && hand.k != null) F.g[hand.k].held = false;
    hand = null;
  };
  F.holding = () => hand;
  F.drop = (kind, X, Y) => {
    const p = spot(X, Y);
    if (abs(p[0]) > ROOM[0] - 0.1 || abs(p[1]) > ROOM[1] - 0.1 || F.bodies.length > 60) return;
    const b = (TOYS[kind] || TOYS.ball)(p);
    b.hue = (ids * 7) % HUE.length;
    if (b.hue == 1) b.hue = 3;
    b.x = p.map((v, i) => max(-ROOM[i] + b.R, min(ROOM[i] - b.R, v)));
  };
  // Turns a portal while time stands still. A portal that turns by itself has no field in the plane. Not while something is in the opening.
  F.turn = (k, f) => {
    const g = F.g[k],
      e = mul(g.e, rot(f));
    if (F.bodies.some(b => !b.gone && !b.fixed && F.g.some(g => no(add(b.x, g.c, -1)) < b.R + 1 + RIM))) return false;
    g.e = e;
    g.home = add(inside(g, g.home), [0, 0]);
    solve();
    return true;
  };
  F.portalAt = (X, Y) => portalAt(spot(X, Y), 0.3)?.k ?? (hand && hand.k);
  F.wide = v => {
    // another opening between the same ends: every body goes to the side where it is now
    const L = F.bodies.filter(b => !b.fixed && !b.gone),
      was = L.map(b => F.g.map(g => P.between(local(g, b.x), F.h)));
    F.h = v;
    L.forEach((b, i) => {
      for (const k of [0, 1])
        if (P.between(local(F.g[k], b.x), v) != was[i][k]) {
          pass(b, k);
          break;
        }
    });
    solve();
  };
  F.again = () => F.load(F.scene.id);
  F.state = () => ({ C, field, hand });
  return F;
};
if (typeof module != 'undefined') module.exports = Flatland;
