// Space as a sheet: a flat slice of the room through both portals, glued together at the portals. sheet.json holds the
// shapes of the sheet, the height on it and the paths of the cubes, computed beforehand by the scripts in ../sheet. The
// arrows come from the solver while the view runs.
//
// The blue portal (0) and the orange one (1) lie at the places c on the x axis and are turned by the angles a. All places
// are places in the room. A place on one side of a door continues at the same place of the other portal, seen in the axes
// of the portals.
const Sheet = (root, D, icon) => {
  const $ = s => root.querySelector(s),
    ints = s => new Int16Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer),
    POS = ints(D.pos),
    HEIGHT = Float32Array.from(ints(D.h), v => v / 4000),
    { M, NY, H, EDGE, lo, hi, D0 } = D,
    NC = NY + 1,
    NP = (M + 1) * NC,
    NV = 3 * NP,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    soft = t => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
    TAU = 2 * Math.PI,
    PI = Math.PI,
    REST = [-D0 / 2, D0 / 2];

  // The scenarios. state(t) gives the places c, angles a, speeds v and turning rates w of the portals, how far the sheet is
  // open (cut), and the things on it. A thing lies at the place x with the angle `turn`, s is half its size.
  const GREEN = [0.16, 0.74, 0.24],
    VIOLET = [0.52, 0.36, 0.95],
    RED = [0.95, 0.3, 0.25],
    thing = (x, o) => ({ x, turn: 0, s: 0.36, round: 0, hue: GREEN, ...o }),
    // a place on the way through the portal, u counted from the line, right of it at the orange portal
    front = (u, o) => thing([u > 0 ? D0 / 2 + u : u - D0 / 2, 0], o),
    // a place on the tube between the portals
    tube = (x, o) => thing([((((x + D0 / 2) % D0) + D0) % D0) - D0 / 2, 0], { hue: VIOLET, ...o }),
    // The angle and the middle of portal k in a state s, and a place in its axes
    local = (s, k, x) => {
      const c = Math.cos(s.a[k]),
        n = Math.sin(s.a[k]),
        u = x[0] - s.c[k];
      return [u * c + x[1] * n, x[1] * c - u * n];
    },
    // A cube on a computed path, 30 places a second. When it changes portals between two of them, it goes on from the
    // first one until the door reaches it, and from there on towards the second one.
    along = (s, path, t, o) => {
      const f = t * 30,
        i = Math.floor(f),
        q = f - i;
      if (i < 1 || i > path.length - 3) return null;
      const mix = (a, b, q) => [0, 1, 2].map(e => a[e] + (b[e] - a[e]) * q),
        [z, a, b, y] = [path[i - 1], path[i], path[i + 1], path[i + 2]];
      let p = mix(a, b, q);
      if (a[3] != b[3]) {
        p = mix(z, a, 1 + q);
        if (local(s, b[4], p)[0] * b[5] <= 0) p = mix(b, y, q - 1);
      }
      return thing([p[0], p[1]], { turn: p[2], s: 0.28, ...o });
    },
    G = 3,
    V0 = 1.6;
  // height on the axis between the portals, x from -D0 / 2 to D0 / 2
  const axis = x => {
    const u = clamp(((x + D0 / 2) / D0) * M, 0, M - 1e-6),
      i = Math.floor(u),
      a = NP + i * NC + NY / 2;
    return x + (1 - u + i) * HEIGHT[a] + (u - i) * HEIGHT[a + NC];
  };
  // The fall round the tube: x at 120 steps a second, and the speed after every lap
  const fall = games => {
    const path = [],
      laps = [];
    let x = 0,
      v = V0,
      far = 0; // the way fallen
    const e = 1e-3,
      h = 1 / 960;
    for (let i = 0; i < 960 * 7; i++) {
      if (i % 8 == 0) path.push([x, laps.length]);
      const g = games ? G : (G * (axis(x + e) - axis(x - e))) / 2 / e;
      v += g * h;
      x -= v * h;
      far += v * h;
      if (x < -D0 / 2) x += D0;
      if (far > D0 * (laps.length + 1)) laps.push(v);
    }
    return { path, laps };
  };
  let falls = null;
  // The orange portal rests for a second and a half, starts to turn within four seconds and then needs ten seconds a turn.
  const SPIN = TAU / 10,
    spun = t => {
      const q = clamp((t - 1.5) / 4, 0, 1);
      return SPIN * (4 * (q * q * q - (q * q * q * q) / 2) + Math.max(0, t - 5.5));
    };
  const LIST = [
    {
      id: 'glue',
      name: 'Gluing',
      T: 14,
      eye: [0.3, -0.62],
      // everything returns to where it started, so the film has no cut
      state: t => {
        const cut = 1 - soft((t - 1) / 3) + soft((t - 11.5) / 2),
          s = clamp((t - 4.2) / 7, 0, 1);
        return { cut, things: [front(1.7 * Math.cos(TAU * s) || 1e-4), tube(-D0 * 2 * soft(s))] };
      },
      say: t =>
        t < 1
          ? 'This is a flat slice of the room that cuts through both portals.'
          : t < 4.2
            ? 'Both portals are the same place, so we bend the slice until they touch. The space between them becomes a tube.'
            : t < 11.5
              ? 'The green cube goes straight through the portals, from orange to blue, and comes back. The purple cube keeps going around the tube in the same direction and returns to its start.'
              : 'Now the slice opens again.'
    },
    {
      id: 'slide',
      name: 'Sliding',
      T: 12,
      eye: [0.3, -0.42],
      arrows: 'space',
      state: t => {
        const s = {
          c: [REST[0], 2.5 + 0.625 * Math.sin((PI / 2) * (t + 0.5))],
          a: [0, 0],
          v: [0, 0.625 * (PI / 2) * Math.cos((PI / 2) * (t + 0.5))]
        };
        return { ...s, things: [along(s, D.slide, t)] };
      },
      say: () =>
        'The orange portal slides back and forth. The arrows show how space moves. Red means fast, and a dot means no motion. The cube comes from the right, goes through the portals three times and leaves on the left.'
    },
    {
      id: 'spin',
      name: 'Spinning',
      T: 28,
      loop: 8, // after two turns the sheet is back, and the film goes on from here
      eye: [0.3, -0.5],
      zoom: 1.02,
      spin: true,
      arrows: 'turn',
      state: t => {
        const s = { c: REST, a: [0, spun(t)], w: [0, SPIN * soft((t - 1.5) / 4)], time: t };
        return { ...s, things: D.turn.cubes.map((c, i) => along(s, c.path, t - c.from, i ? { hue: VIOLET } : {})) };
      },
      say: t =>
        t < 1.5
          ? 'Both portals are at rest, as in “Gluing”.'
          : t < 10
            ? 'The orange portal spins like a coin. Round arrows show how a floating cube starts to turn: near orange the same way at half the speed, near blue the other way, far away not at all.'
            : 'After one turn the sheet has become its mirror image and shows its other side. After two turns it looks the same as before. On the way it stretches near the portals and passes through itself.'
    },
    {
      id: 'fall',
      name: 'Gravity',
      T: 7,
      fade: true,
      eye: [2.35, -0.5],
      up: true,
      arrows: 'pull',
      pick: ['Gravity goes through', 'As in Portal games'],
      state: (t, other) => {
        falls ||= [fall(false), fall(true)];
        const P = falls[+other].path,
          f = clamp(t * 120, 0, P.length - 1.001),
          i = Math.floor(f);
        let x = P[i][0],
          y = P[i + 1][0];
        if (y > x + 1) y -= D0;
        return {
          height: other ? 2 : 1,
          lap: P[i][1],
          things: [tube(x + (y - x) * (f - i), { s: 0.26, round: 1, hue: RED })]
        };
      },
      say: (t, other, s) => {
        const v = [V0, ...falls[+other].laps.slice(0, s.lap)].slice(-4).map(v => v.toFixed(1));
        return other
          ? 'Gravity is the same everywhere here. At the portals the height of the ball jumps back to the top, so the ball gets faster on every lap. Speed from lap to lap: ' +
              v.join(', ') +
              '.'
          : 'The arrows show the pull, and the colours show the potential energy. This energy is the same at both portals, so the ball gets no faster. Speed from lap to lap: ' +
              v.join(', ') +
              '.';
      }
    },
    {
      id: 'root',
      name: 'Around the edge',
      T: 9,
      eye: [0.25, -0.75],
      pick: ['Room', 'Square root'],
      ring: 0.72,
      state: (t, other) => {
        const w = clamp((t - 0.6) / 7.6, 0, 1),
          f = PI / 2 + 2 * TAU * w,
          k = +(w < 0.25 || w >= 0.75);
        return {
          root: other,
          lap: w,
          things: [thing([REST[k] + 0.72 * Math.cos(f), 1 + 0.72 * Math.sin(f)], { s: 0.15, round: 1, hue: RED })]
        };
      },
      say: (t, other, s) =>
        other
          ? 'We write each place as a complex number, with 0 at the edge. The flat picture shows the square roots of these numbers. A square root halves all angles, so a lap takes only 360° here. The coloured line is the opening, and each side of it belongs to one of the portals. Walked so far: ' +
            Math.round(360 * s.lap) +
            '°.'
          : 'A full lap around the edge of a portal takes 720°: 360° around the orange portal and 360° around the blue one. This is why the sheet is crumpled there. Walked so far: ' +
            Math.round(720 * s.lap) +
            '°.'
    }
  ];

  // The nets. `sheet` has three patches of cells: left of blue, between the portals, right of orange. `spin` is the net for
  // the turning portal. For every corner: place in the room (x), place on the sheet (p), normal (n) and the height (h).
  const triangles = (patches, m, n, flip) => {
    const t = [];
    for (let p = 0; p < patches; p++)
      for (let i = 0; i < m; i++)
        for (let j = 0; j < n; j++) {
          const a = (p * (m + 1) + i) * (n + 1) + j,
            b = a + n + 1;
          t.push(...(flip(p, i) == j < n / 2 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b, a + 1, b, b + 1, a + 1]));
        }
    return Uint16Array.from(t);
  };
  const net = (patches, m, n, flip, weld) => {
    const N = patches * (m + 1) * (n + 1);
    return {
      m,
      n,
      N,
      P: new Float32Array(3 * N),
      Q: new Float32Array(3 * N),
      V: new Float32Array(9 * N),
      T: triangles(patches, m, n, flip),
      weld
    };
  };
  const pairs = (n, lo, hi, plain, glued) => {
    const L = [];
    for (let j = 0; j <= n; j++)
      for (const [a, b] of j < lo || j > hi ? plain : glued) L.push([a * (n + 1) + j, b * (n + 1) + j]);
    return L;
  };
  const sheet = net(
      3,
      M,
      NY,
      (p, i) => i < M / 2,
      pairs(
        NY,
        lo,
        hi,
        [
          [M, M + 1],
          [2 * M + 1, 2 * M + 2]
        ],
        [
          [M, 2 * M + 2],
          [M + 1, 2 * M + 1]
        ]
      )
    ),
    spin = Turning(D.turn, D);
  const normals = (k, open) => {
    const { P, Q, T } = k;
    Q.fill(0);
    for (let t = 0; t < T.length; t += 3) {
      const u = 3 * T[t],
        v = 3 * T[t + 1],
        w = 3 * T[t + 2],
        ax = P[v] - P[u],
        ay = P[v + 1] - P[u + 1],
        az = P[v + 2] - P[u + 2],
        bx = P[w] - P[u],
        by = P[w + 1] - P[u + 1],
        bz = P[w + 2] - P[u + 2],
        x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx;
      for (const o of [u, v, w]) {
        Q[o] += x;
        Q[o + 1] += y;
        Q[o + 2] += z;
      }
    }
    if (!open)
      for (const [u, v, s = 1] of k.weld)
        for (let i = 0; i < 3; i++) {
          Q[3 * u + i] += s * Q[3 * v + i];
          Q[3 * v + i] = s * Q[3 * u + i];
        }
  };
  // widths of the patches of the sheet and where they start
  const wide = c => [
    [-EDGE, c[0] + EDGE],
    [c[0], c[1] - c[0]],
    [c[1], EDGE - c[1]]
  ];
  const buildSheet = s => {
    const { P, Q, V } = sheet,
      d = s.c[1] - s.c[0],
      f = s.cut ? clamp((1 - s.cut) * 10, 0, 9.999) : clamp(((d - D0) / (D.D1 - D0)) * 5, 0, 4.999),
      i0 = Math.floor(f),
      a = 3 * NV * (i0 + (s.cut ? 0 : 10)),
      b = a + 3 * NV,
      m = f - i0,
      W = wide(s.c),
      own = [EDGE - d / 2, d, EDGE - d / 2]; // widths of the patches when the shapes were made
    for (let p = 0, v = 0; p < 3; p++)
      for (let i = 0; i <= M; i++) {
        // the same distance from the portal as in the computed shape
        const q = (W[p][1] / own[p]) * (p == 0 ? M - i : i),
          u = p == 0 ? M - q : q,
          e = clamp(Math.floor(u), 0, M - 1),
          t = u - e,
          x = W[p][0] + (W[p][1] * i) / M;
        for (let j = 0; j <= NY; j++, v++) {
          const o = 3 * ((p * (M + 1) + e) * NC + j),
            n = o + 3 * NC;
          for (let k = 0; k < 3; k++)
            P[3 * v + k] =
              ((1 - m) * ((1 - t) * POS[a + o + k] + t * POS[a + n + k]) +
                m * ((1 - t) * POS[b + o + k] + t * POS[b + n + k])) /
              4000;
          V[9 * v + 6] = x;
          V[9 * v + 7] = -H + (2 * H * j) / NY;
          V[9 * v + 8] = x + (s.height == 1 ? HEIGHT[v] : 0);
        }
      }
    normals(sheet, s.cut && s.cut < 0.999);
    for (let v = 0; v < NV; v++)
      for (let k = 0; k < 3; k++) {
        V[9 * v + k] = P[3 * v + k];
        V[9 * v + 3 + k] = Q[3 * v + k];
      }
  };
  // Where a place of the room lies on the sheet: the point and the images of a step to the right and a step up, or null
  // where the sheet does not reach.
  const lay = (s, x, y) => {
    if (s.spin) return spin.lay(x, y);
    let k = sheet,
      p,
      u,
      v,
      du,
      dv,
      c = 1,
      n = 0;
    {
      p = x < s.c[0] ? 0 : x > s.c[1] ? 2 : 1;
      const [x0, w] = wide(s.c)[p];
      du = M / w;
      dv = NY / 2 / H;
      u = (x - x0) * du;
      v = (y + H) * dv;
    }
    const i = clamp(Math.floor(u), 0, k.m - 1),
      j = clamp(Math.floor(v), 0, k.n - 1),
      a = 3 * ((p * (k.m + 1) + i) * (k.n + 1) + j),
      b = a + 3 * (k.n + 1),
      P = k.P,
      o = [0, 0, 0],
      r = [0, 0, 0],
      l = [0, 0, 0];
    u -= i;
    v -= j;
    for (let e = 0; e < 3; e++) {
      const A = P[a + e],
        B = P[b + e],
        C = P[a + 3 + e],
        E = P[b + 3 + e],
        U = ((1 - v) * (B - A) + v * (E - C)) * du,
        W = ((1 - u) * (C - A) + u * (E - B)) * dv;
      o[e] = (1 - u) * ((1 - v) * A + v * C) + u * ((1 - v) * B + v * E);
      r[e] = U * c - W * n;
      l[e] = U * n + W * c;
    }
    return [o, r, l];
  };

  // Arrows. A spot has a place in the room and a size, and never crosses a door: around each portal the spots belong to the
  // portal and move with it, and elsewhere they rest in the room. Where the two kinds meet they shrink to nothing.
  const rows = (d, m) => Array.from({ length: 2 * m + 1 }, (_, i) => (i - m) * d),
    FINE = {
      grid: rows(0.45, 12).flatMap(x => rows(0.45, 6).map(y => [x, y])),
      near: rows(0.45, 3.5)
        .flatMap(x => rows(0.45, 3.5).map(y => [x, y]))
        .filter(p => Math.hypot(...p) < 1.75)
    },
    // The round arrows are larger. Their portals only turn, so none of these spots comes close to another one.
    COARSE = {
      grid: rows(0.6, 9)
        .flatMap(x => rows(0.6, 4).map(y => [x, y]))
        .filter(([x, y]) => Math.hypot(Math.abs(x) - D0 / 2, y) > 1.85),
      near: rows(0.6, 2.5)
        .flatMap(x => rows(0.6, 2.5).map(y => [x, y]))
        .filter(p => Math.hypot(...p) < 1.55)
    },
    CORNERS = 72, // most corners of a mark
    MOST = CORNERS * (FINE.grid.length + 2 * FINE.near.length),
    flatArrows = new Float32Array(6 * MOST),
    sheetArrows = new Float32Array(6 * MOST);
  let solver = null,
    pulls = null,
    inFlat = 0,
    onSheet = 0;
  const { turn, mul } = Field,
    faceX = turn([0, 1, 0], PI / 2),
    Z = [0, 0, 0],
    mouths = s =>
      [0, 1].map(k => ({
        c: [s.c[k], 0, 0],
        Q: mul(turn([0, 1, 0], -s.a[k]), faceX),
        V: [s.v[k], 0, 0],
        O: [0, -s.w[k], 0],
        a: Z,
        dO: Z,
        r: 1,
        m: 1,
        I: 1
      }));
  // The places of the spots around the two portals
  const beside = (s, near) =>
    [0, 1].flatMap(k =>
      near.map(([x, y]) => {
        const c = Math.cos(s.a[k]),
          n = Math.sin(s.a[k]);
        return [s.c[k] + x * c - y * n, x * n + y * c];
      })
    );
  const spots = s => {
    const L = [];
    for (const [x, y] of FINE.grid) {
      // the size: gone near a portal
      const f = Math.min(...[0, 1].map(k => soft((Math.hypot(x - s.c[k], y) - 1.55) / 0.35)));
      if (f > 0.01) L.push([x, y, f]);
    }
    beside(s, FINE.near).forEach(([x, y], i) => {
      const f = soft((1.8 - Math.hypot(...FINE.near[i % FINE.near.length])) / 0.35) * soft((EDGE - Math.abs(x)) / 0.3);
      if (f > 0.01) L.push([x, y, f]);
    });
    return L;
  };
  // the outline of an arrow along and across: a shaft and a head, or a dot; l is its length, z the size of its surroundings
  const outline = (l, z) => {
    const big = clamp((l / z - 0.11) / 0.2, 0, 1),
      h = Math.min(0.42 * z, 0.55 * l),
      w = 0.062 * z,
      t = l / 2,
      e = 0.05 * z;
    return big > 0
      ? [-t, -w, t - h, -w, t - h, w, -t, -w, t - h, w, -t, w, t - h, -3 * w * big - w, t, 0, t - h, 3 * w * big + w]
      : [-e, -e, e, -e, e, e, -e, -e, e, e, -e, e, 0, 0, 0, 0, 0, 0];
  };
  // A round arrow. It goes around its middle by the angle `way`, `at` is the angle where it starts, and z is the size of its
  // surroundings. For a small angle it shrinks to a dot.
  const round = (way, at, z) => {
    const n = 11,
      big = clamp((Math.abs(way) - 0.1) / 2, 0, 1),
      R = 0.4 * z,
      w = 0.055 * z,
      head = Math.sign(way) * Math.min(0.75, 0.45 * Math.abs(way)), // the angle taken by the head
      P = (r, f) => [r * Math.cos(f), r * Math.sin(f)],
      out = [];
    if (!big) return outline(0, z);
    for (let i = 0; i < n; i++) {
      const [f, g] = [i, i + 1].map(j => at + ((way - head) * j) / n),
        [a, b, c, d] = [P(R - w, f), P(R + w, f), P(R + w, g), P(R - w, g)];
      out.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    const f = at + way - head;
    out.push(...P(R - w - 2.8 * w * big, f), ...P(R + w + 2.8 * w * big, f), ...P(R, at + way));
    return out;
  };
  const put = (T, n, shape, cx, cy, heat, at) => {
    const N = shape.length / 2;
    for (let e = 0; e < N; e++) {
      const a = shape[2 * e],
        b = shape[2 * e + 1],
        o = 6 * (n + e);
      at(T, o, a * cx - b * cy, a * cy + b * cx);
      T[o + 5] = heat;
    }
    return n + N;
  };
  // The turning rate of space next to a spinning portal, at every spot and in units of the rate of the portal, for the angles
  // 2 PI j / TURNS of the portal, and how far space has turned there since the angle 0. Both depend on the angle only. Space
  // turns at the rate -w in the room, and the slice is seen from the side to which its turns are counted.
  const TURNS = 24,
    rounds = s => [...COARSE.grid, ...beside(s, COARSE.near)];
  let turned = null;
  const turning = a => {
    solver ||= Field(4, 6, 12);
    turned ||= (() => {
      const at = j => ({ c: REST, a: [0, (TAU * j) / TURNS], v: [0, 0], w: [0, 1] }),
        rate = Array.from({ length: TURNS }, (_, j) => {
          const S = solver.now(mouths(at(j)), Z, 0);
          return Float32Array.from(rounds(at(j)), ([x, y]) => solver.field(S, [x, 0, y]).w[1]);
        }),
        sum = [new Float32Array(rate[0].length)];
      rate.forEach((r, j) => sum.push(r.map((v, i) => sum[j][i] + ((v + rate[(j + 1) % TURNS][i]) * PI) / TURNS)));
      return { rate, sum };
    })();
    const { rate, sum } = turned,
      laps = Math.floor(a / TAU),
      f = (a / TAU - laps) * TURNS,
      j = Math.min(TURNS - 1, Math.floor(f)),
      q = f - j,
      h = TAU / TURNS;
    return i => {
      const [r, s] = [rate[j][i], rate[(j + 1) % TURNS][i]],
        [b, c] = [sum[j][i], sum[j + 1][i]];
      return [
        r + (s - r) * q,
        // a cubic curve with the known values and slopes
        laps * sum[TURNS][i] + b + (c - b) * q * q * (3 - 2 * q) + h * q * (1 - q) * (r * (1 - q) - s * q)
      ];
    };
  };
  const aim = s => {
    inFlat = onSheet = 0;
    // a mark at the place x, y with the size f; [cx, cy] is where the shape's first axis points
    const mark = (x, y, shape, cx, cy, heat) => {
      inFlat = put(flatArrows, inFlat, shape, cx, cy, heat, (T, o, p, q) => {
        T[o + 3] = x + p;
        T[o + 4] = y + q;
      });
      const at = lay(s, x, y);
      if (!at) return;
      const [P, U, W] = at;
      onSheet = put(sheetArrows, onSheet, shape, cx, cy, heat, (T, o, p, q) => {
        for (let e = 0; e < 3; e++) T[o + e] = P[e] + p * U[e] + q * W[e];
      });
    };
    if (cur.arrows == 'turn') {
      const all = turning(s.a[1] + again * SPIN * (cur.T - cur.loop)),
        full = s.w[1] / SPIN;
      // an arrow at half the rate of the portal goes almost all the way round, and slow ones are still seen
      rounds(s).forEach(([x, y], i) => {
        const [rate, start] = all(i),
          q = Math.tanh((rate * full) / 0.18);
        mark(x, y, round(5.2 * q, start, 0.6), 1, 0, q);
      });
      return;
    }
    solver ||= Field(4, 6, 12);
    const pull = cur.arrows == 'pull',
      S = pull && pulls ? null : solver.now(mouths(s), pull ? [-1, 0, 0] : Z, 0),
      L = pull ? FINE.grid.map(([x, y]) => [x, y, 1]) : spots(s);
    if (pull && !pulls)
      pulls = L.map(([x, y]) => {
        const { g } = solver.field(S, [x, 0, y]);
        return [0.55 * (g[0] - 1), 0.55 * g[2]]; // the solver leaves out the gravity far away
      });
    L.forEach(([x, y, f], i) => {
      let v;
      if (pull) v = s.height == 2 ? [-0.55, 0] : pulls[i];
      else {
        const { A } = solver.field(S, [x, 0, y]);
        v = [-A[0], -A[2]];
      }
      const n = Math.hypot(v[0], v[1]) || 1e-9,
        z = 0.45 * f;
      mark(x, y, outline(0.93 * z * Math.tanh(n / 0.55), z), v[0] / n, v[1] / n, clamp((n - 0.12) / 0.6, 0, 1));
    });
  };

  // Drawing.
  const VS = `#version 300 es
in vec3 p,n;in vec2 x;in float h;uniform mat4 view;uniform mat3 turn;uniform float flat_;out vec2 X;out float Hh;out vec3 k;
void main(){gl_Position=view*vec4(flat_>.5?vec3(x,0.):p,1.);X=x;Hh=h;k=turn*n;}`,
    FS = `#version 300 es
precision highp float;in vec2 X;in float Hh;in vec3 k;uniform float lit,tall,ring,root;uniform vec4 gate[2],thing[4],look[4];uniform vec3 hue[4];uniform vec2 full;out vec4 o;
bool through(vec2 a,vec2 b){return a.x*b.x<0.&&abs(a.y+(b.y-a.y)*a.x/(a.x-b.x))<1.;}
float edge(float d,float w){return clamp(.5-d/w,0.,1.);}
void main(){
 vec2 P[2],x=X;float own=-1.,h=Hh,px=1.;
 if(root>.5){ // the place whose square root is drawn here
  vec2 w=(gl_FragCoord.xy-full)/lit;float r=dot(w,w);px=2.*length(w)/lit+1e-4;if(r>1.12){o=vec4(.071,.094,.102,1);return;}
  vec2 q=vec2(0,1)+vec2(w.x*w.x-w.y*w.y,2.*w.x*w.y);own=w.x+w.y>0.?1.:0.;int i=int(own);P[i]=q;P[1-i]=vec2(99);x=gate[i].xy+q;}
 else for(int i=0;i<2;i++){vec2 q=x-gate[i].xy;P[i]=vec2(q.x*gate[i].z+q.y*gate[i].w,-q.x*gate[i].w+q.y*gate[i].z);}
 vec2 w=root>.5?vec2(px):fwidth(x)+1e-5;float a=max(w.x,w.y);
 // the two faces of the sheet
 bool back=root<.5&&lit>.5&&!gl_FrontFacing;
 vec3 c=back?vec3(.40,.63,.62):vec3(.88,.86,.80);
 if(own>-.5)c=mix(c,own>.5?vec3(1.,.72,.45):vec3(.55,.76,1.),.42);
 if(tall>.5){float t=clamp(h/11.+.5,0.,1.);c=mix(vec3(.38,.50,.72),mix(vec3(.80,.82,.74),vec3(.98,.80,.45),clamp(2.*t-1.,0.,1.)),clamp(2.*t,0.,1.));
  float e=fwidth(h)+1e-5,q=abs(fract(h*2.-.5)-.5)/2.;c=mix(c,c*.7,edge(q-.3*e-.004,e));}
 else{vec2 q=abs(fract(x*2.-.5)-.5)/2.;float t=root>.5?0.:.004;c=mix(c,back?vec3(.22,.40,.40):vec3(.58,.61,.60),max(edge(q.x-.5*w.x-t,w.x),edge(q.y-.5*w.y-t,w.y))*clamp(1.4-a*5.,0.,1.));}
 if(ring>0.)for(int i=0;i<2;i++)c=mix(c,vec3(.55,.2,.18),.8*edge(abs(length(P[i]-vec2(0,1))-ring)-.02,a));
 for(int i=0;i<4;i++){float m=look[i].x;if(m<=0.)continue;int own2=int(look[i].z);
  for(int j=0;j<2;j++){vec2 q=P[j],p=thing[i].xy;if(through(q,p)==(j==own2))continue;q-=p;q=vec2(q.x*thing[i].z+q.y*thing[i].w,-q.x*thing[i].w+q.y*thing[i].z);
   float d=look[i].y>.5?length(q)-m:max(abs(q.x),abs(q.y))-m;c=mix(c,mix(hue[i],hue[i]*.55,edge(-d-.045,a)<.5&&d>-.045?1.:0.),edge(d,a));}}
 for(int i=0;i<2;i++){float d=max(abs(P[i].x)-max(.045,2.*a),abs(P[i].y)-1.),e=a;if(root>.5){vec2 w=gl_FragCoord.xy-full;d=i==int(own)?abs(w.x+w.y)*.707-3.:9.;e=1.;}c=mix(c,i==0?vec3(.2,.55,1.):vec3(1.,.5,.08),edge(d,e));}
 if(root<.5&&lit>.5)c*=mix(.34,1.05,pow(abs(normalize(k).z),.7));
 o=vec4(c,1);}`,
    AV = `#version 300 es
in vec3 p;in vec2 x;in float f;uniform mat4 view;uniform float flat_;out float a;void main(){gl_Position=view*vec4(flat_>.5?vec3(x,0.):p,1.);gl_Position.z-=.012*gl_Position.w;a=f;}`,
    AF = `#version 300 es
precision highp float;in float a;out vec4 o;void main(){o=vec4(mix(vec3(.13,.2,.23),a<0.?vec3(.02,.3,.85):vec3(.88,.14,.08),abs(a)),1);}`;
  const cv = $('canvas');
  let gl = null,
    prog,
    darts,
    vb,
    ib,
    db;
  const compile = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs]
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    const at = {};
    return { p, u: k => (at[k] ??= gl.getUniformLocation(p, k)) };
  };
  const start = () => {
    gl = cv.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) return false;
    prog = compile(VS, FS);
    darts = compile(AV, AF);
    vb = gl.createBuffer();
    ib = gl.createBuffer();
    db = gl.createBuffer();
    return true;
  };
  cv.addEventListener('webglcontextlost', e => e.preventDefault());
  cv.addEventListener('webglcontextrestored', start);
  const attribs = (p, list, size) => {
    let o = 0;
    for (const [k, n] of list) {
      const l = gl.getAttribLocation(p, k);
      if (l >= 0) {
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, n, gl.FLOAT, false, 4 * size, 4 * o);
      }
      o += n;
    }
  };
  let cur = LIST[0],
    time = 0,
    other = false,
    playing = true,
    again = 0, // how often the film has gone back to `loop`, so that the round arrows go on turning
    yaw = 0,
    pitch = 0,
    seen = '';
  const matrix = (as, zoom) => {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      // columns: where the axes of the sheet point on the screen
      R = [cy, sy * sp, -sy * cp, 0, cp, sp, sy, -cy * sp, cy * cp],
      dist = 15,
      f = (dist / 4.7) * zoom * Math.min(1, as / 1.12),
      near = 5,
      far = 30,
      a = (far + near) / (near - far),
      b = (2 * far * near) / (near - far),
      c = [0, 0, cur.spin ? 0 : -0.35],
      t = [0, 1, 2].map(i => R[6 + i] * c[2]),
      m = new Float32Array(16);
    for (let i = 0; i < 3; i++) {
      m[4 * i] = (f / as) * R[3 * i];
      m[4 * i + 1] = f * R[3 * i + 1];
      m[4 * i + 2] = a * R[3 * i + 2];
      m[4 * i + 3] = -R[3 * i + 2];
    }
    m[12] = (-f / as) * t[0];
    m[13] = -f * t[1];
    m[14] = a * (-t[2] - dist) + b;
    m[15] = t[2] + dist;
    return [m, Float32Array.from(R)];
  };
  const draw = () => {
    if (!gl || gl.isContextLost()) return;
    const s = {
        c: REST,
        a: [0, 0],
        v: [0, 0],
        w: [0, 0],
        cut: 0,
        height: 0,
        things: [],
        ...cur.state(time, other),
        spin: cur.spin
      },
      r = Math.min(devicePixelRatio || 1, 2),
      W = Math.round(cv.clientWidth * r),
      Hh = Math.round(cv.clientHeight * r),
      wide = W > 1.15 * Hh,
      part = cur.up ? 0.5 : 0.6; // share of the sheet
    if (!W || !Hh) return;
    if (cv.width != W || cv.height != Hh) {
      cv.width = W;
      cv.height = Hh;
    }
    buildSheet(s);
    if (s.spin) spin.build(s.time, s.a[1]);
    if (cur.arrows) aim(s);
    gl.viewport(0, 0, W, Hh);
    gl.clearColor(0.071, 0.094, 0.102, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(prog.p);
    const u = prog.u,
      list = [0, 1, 2, 3].map(i => {
        const q = s.things[i];
        if (!q)
          return [
            [0, 0, 1, 0],
            [0, 0, 0, 0],
            [0, 0, 0]
          ];
        // the thing in the axes of the nearer portal
        const k = +(Math.hypot(q.x[0] - s.c[1], q.x[1]) < Math.hypot(q.x[0] - s.c[0], q.x[1])),
          c = Math.cos(s.a[k]),
          n = Math.sin(s.a[k]),
          x = q.x[0] - s.c[k],
          y = q.x[1];
        return [
          [x * c + y * n, y * c - x * n, Math.cos(q.turn - s.a[k]), Math.sin(q.turn - s.a[k])],
          [q.s, q.round, k, 0],
          q.hue
        ];
      });
    gl.uniform4fv(
      u('gate'),
      [0, 1].flatMap(i => [s.c[i], 0, Math.cos(s.a[i]), Math.sin(s.a[i])])
    );
    gl.uniform4fv(
      u('thing'),
      list.flatMap(q => q[0])
    );
    gl.uniform4fv(
      u('look'),
      list.flatMap(q => q[1])
    );
    gl.uniform3fv(
      u('hue'),
      list.flatMap(q => q[2])
    );
    gl.uniform1f(u('tall'), s.height);
    gl.uniform1f(u('ring'), cur.ring || 0);
    // first the sheet, then the flat slice of the room or its square root
    const boxes = wide
      ? [
          [0, 0, Math.round(W * 0.55), Hh],
          [Math.round(W * 0.55), 0, W - Math.round(W * 0.55), Hh - 26 * r]
        ]
      : [
          [0, Math.round(Hh * (1 - part)), W, Math.round(Hh * part)],
          [0, 0, W, Math.round(Hh * (1 - part) - 22 * r)]
        ];
    for (let i = 0; i < 2; i++) {
      const [x, y, w, h] = boxes[i],
        as = w / h,
        flat = i == 1;
      gl.viewport(x, y, w, h);
      let m, R;
      if (!flat) [m, R] = matrix(as, (cur.zoom || 1.12) - 0.4 * s.cut);
      else {
        const k = cur.up
          ? Math.min((1.9 * 1) / (2 * EDGE), (1.86 * as) / (2 * H))
          : Math.min(1.9 / (2 * EDGE), 1.8 / as / (2 * H)) * as;
        // k is the scale in units of the height; up means that x points up
        m = new Float32Array(
          cur.up
            ? [0, k, 0, 0, -k / as, 0, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 1]
            : [k / as, 0, 0, 0, 0, k, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 1]
        );
        R = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      }
      gl.useProgram(prog.p);
      const net = s.spin && !flat ? spin : sheet;
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, net.V, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, net.T, gl.DYNAMIC_DRAW);
      attribs(
        prog.p,
        [
          ['p', 3],
          ['n', 3],
          ['x', 2],
          ['h', 1]
        ],
        9
      );
      gl.uniformMatrix4fv(u('view'), false, m);
      gl.uniformMatrix3fv(u('turn'), false, R);
      gl.uniform1f(u('flat_'), +flat);
      const root = flat && s.root;
      gl.uniform1f(u('root'), +!!root);
      gl.uniform1f(u('lit'), root ? 0.44 * Math.min(w, h) : +!flat);
      gl.uniform2f(u('full'), x + w / 2, y + h / 2);
      if (root) {
        // any triangles covering the box will do
        gl.uniformMatrix4fv(
          u('view'),
          false,
          new Float32Array([1.1 / EDGE, 0, 0, 0, 0, 1.1 / H, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 1])
        );
      }
      gl.drawElements(gl.TRIANGLES, net.T.length, gl.UNSIGNED_SHORT, 0);
      if (cur.arrows) {
        gl.useProgram(darts.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, db);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          flat ? flatArrows : sheetArrows,
          gl.DYNAMIC_DRAW,
          0,
          6 * (flat ? inFlat : onSheet)
        );
        attribs(
          darts.p,
          [
            ['p', 3],
            ['x', 2],
            ['f', 1]
          ],
          6
        );
        gl.uniformMatrix4fv(darts.u('view'), false, m);
        gl.uniform1f(darts.u('flat_'), +flat);
        gl.drawArrays(gl.TRIANGLES, 0, flat ? inFlat : onSheet);
      }
    }
    cv.style.opacity = cur.fade && other ? soft(Math.min(time, cur.T - time) / 0.35) : 1;
    const L = $('.under');
    L.textContent = s.root ? 'The square root of the slice, close to the edge' : 'The same slice, lying flat';
    L.style.left = wide ? '55%' : 0;
    L.style.top = wide ? '6px' : 100 * part + '%';
    const text = cur.say(time, other, s);
    if (text != seen) $('.tell').textContent = seen = text;
    const range = $('input');
    if (!range.moving) range.value = (1000 * time) / cur.T;
  };
  const dress = () => {
    $('.play').replaceChildren(icon(playing ? 'pause' : 'play'));
    $('.play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    [...$('.tabs').children].forEach((b, i) => b.setAttribute('aria-pressed', LIST[i] == cur));
    $('.pick').style.visibility = cur.pick ? '' : 'hidden';
    if (cur.pick) $('.pick').replaceChildren(...cur.pick.map((n, i) => button(n, () => choose(!!i), other == !!i)));
  };
  const button = (text, act, on) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = act;
    b.setAttribute('aria-pressed', !!on);
    return b;
  };
  const choose = v => {
    other = v;
    dress();
    draw();
  };
  const go = s => {
    cur = s;
    time = again = 0;
    other = false;
    playing = true;
    [yaw, pitch] = s.eye;
    dress();
    $('.tabs').children[LIST.indexOf(s)].scrollIntoView({ block: 'nearest', inline: 'center' });
    draw();
  };
  $('.tabs').append(...LIST.map(s => button(s.name, () => go(s))));
  $('.play').onclick = () => {
    playing = !playing;
    if (playing && time >= cur.T - 0.02) time = again = 0;
    dress();
  };
  const range = $('input');
  range.oninput = () => {
    playing = false;
    range.moving = true;
    time = (range.value / 1000) * cur.T;
    again = 0;
    dress();
    draw();
    range.moving = false;
  };
  range.onchange = () => range.blur();
  let hold = null;
  cv.onpointerdown = e => {
    hold = [e.clientX, e.clientY];
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = e => {
    if (!hold) return;
    yaw += (e.clientX - hold[0]) * 0.008;
    pitch = clamp(pitch - (e.clientY - hold[1]) * 0.008, -1.5, 1.5);
    hold = [e.clientX, e.clientY];
    if (!playing) draw();
  };
  cv.onpointerup = cv.onpointercancel = () => (hold = null);
  let last = 0;
  return {
    on: false,
    list: LIST,
    show(on, id) {
      cur = LIST.find(s => s.id == id) || cur;
      this.on = on;
      root.hidden = !on;
      if (!on) return;
      if (!gl && !start()) return ($('.tell').textContent = 'This browser cannot draw the sheet, because it does not support WebGL 2.');
      go(cur);
    },
    play: () => $('.play').click(),
    // draws the next picture, `now` in milliseconds
    frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playing) {
        time += dt;
        if (time > cur.T) {
          time = cur.loop ? time - cur.T + cur.loop : 0;
          again += +!!cur.loop;
        }
      } else if (cv.width == Math.round(cv.clientWidth * Math.min(devicePixelRatio || 1, 2))) return;
      draw();
    },
    // for the tests
    set(id, t, o = false, eye) {
      const s = LIST.find(s => s.id == id);
      if (s != cur) go(s);
      playing = false;
      time = t;
      again = 0;
      if (other != o) choose(o);
      if (eye) [yaw, pitch] = eye;
      dress();
      draw();
    }
  };
};

// The sheet of a spinning portal: the shapes that the springs in ../spin/sim.js went through, stored as a mean shape and a
// few parts with a share for every 1/30 s. A disc around the orange portal turns with it. A ring of triangles joins the disc
// to the rest of the room, and its corners lie at the corners of both sides, whatever the angle.
const Turning = (D, { D0 }) => {
  const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer,
    X = new Float32Array(raw(D.places)), // places in the slice, those of the disc from the middle of the portal
    ids = new Uint16Array(raw(D.ids)), // the place on the sheet
    T0 = new Uint16Array(raw(D.tri)),
    share = new Int16Array(raw(D.share)),
    { N, nr, parts: R, sizes } = D,
    C = D0 / 2,
    n = X.length / 2,
    S = 3 * D.n,
    basis = Float32Array.from([...new Int16Array(raw(D.fine)), ...new Int8Array(raw(D.rough))]),
    frames = share.length / R,
    P0 = new Float32Array(S),
    Q0 = new Float32Array(S),
    all = n + 4 * N,
    P = new Float32Array(3 * all),
    V = new Float32Array(9 * all),
    TAU = 2 * Math.PI,
    RI = Math.hypot(X[2 * nr], X[2 * nr + 1]),
    RO = Math.hypot(X[0] - C, X[1]),
    ring = [];
  for (let i = 0; i < 2 * N; i++) {
    const a = n + 2 * i,
      b = n + 2 * ((i + 1) % (2 * N));
    ring.push(a, b + 1, a + 1, a, b, b + 1);
  }
  // each corner of the ring lies between two corners a and b, the share f from b
  const from = new Uint16Array(8 * N),
    f = new Float32Array(4 * N),
    T = new Uint16Array(T0.length + ring.length);
  T.set(T0);
  T.set(ring, T0.length);
  let cos = 1,
    sin = 0,
    angle = 0;
  const cross = (P, a, b, c) => {
    const ax = P[b] - P[a],
      ay = P[b + 1] - P[a + 1],
      az = P[b + 2] - P[a + 2],
      bx = P[c] - P[a],
      by = P[c + 1] - P[a + 1],
      bz = P[c + 2] - P[a + 2];
    return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  };
  // the sheet at the time t with the portal at the angle a
  const build = (t, a) => {
    angle = a;
    cos = Math.cos(a);
    sin = Math.sin(a);
    const u = Math.max(0, Math.min(frames - 1.001, t * 30)),
      i = Math.floor(u),
      q = u - i,
      at = k => R * Math.max(0, Math.min(frames - 1, k)),
      w = [
        (-q * (1 - q) ** 2) / 2,
        1 + q * q * (1.5 * q - 2.5),
        (q * (1 + q * (4 - 3 * q))) / 2,
        (q * q * (q - 1)) / 2
      ];
    P0.fill(0);
    for (let r = 0; r <= R; r++) {
      let c = 1; // the first part is the mean shape
      if (r)
        c =
          w[0] * share[at(i - 1) + r - 1] +
          w[1] * share[at(i) + r - 1] +
          w[2] * share[at(i + 1) + r - 1] +
          w[3] * share[at(i + 2) + r - 1];
      c *= sizes[r];
      for (let e = 0, o = r * S; e < S; e++) P0[e] += c * basis[o + e];
    }
    // the ring: at every corner of the room's side and of the disc's side a point on both sides
    const v = ((((a * N) / TAU) % N) + N) % N,
      k = Math.floor(v),
      d = v - k;
    for (let i = 0; i < N; i++) {
      const o = 4 * i,
        set = (j, x, y, z) => ((from[2 * (o + j)] = x), (from[2 * (o + j) + 1] = y), (f[o + j] = z));
      set(0, i, (i + 1) % N, 0);
      set(1, nr + ((i - k - 1 + 2 * N) % N), nr + ((i - k + N) % N), 1 - d);
      set(2, i, (i + 1) % N, d);
      set(3, nr + ((i - k + N) % N), nr + ((i - k + 1 + N) % N), 0);
    }
    Q0.fill(0);
    for (let e = 0; e < T0.length; e += 3) {
      const [a, b, c] = [3 * ids[T0[e]], 3 * ids[T0[e + 1]], 3 * ids[T0[e + 2]]],
        m = cross(P0, a, b, c);
      for (const o of [a, b, c]) for (let j = 0; j < 3; j++) Q0[o + j] += m[j];
    }
    for (let e = 0; e < all; e++) {
      const o = 9 * e;
      if (e < n) {
        const g = 3 * ids[e],
          x = X[2 * e],
          y = X[2 * e + 1];
        for (let j = 0; j < 3; j++) {
          V[o + j] = P[3 * e + j] = P0[g + j];
          V[o + 3 + j] = Q0[g + j];
        }
        V[o + 6] = e >= nr && D.own[e] == '1' ? C + x * cos - y * sin : x;
        V[o + 7] = e >= nr && D.own[e] == '1' ? x * sin + y * cos : y;
      } else {
        const l = e - n,
          A = 9 * from[2 * l],
          B = 9 * from[2 * l + 1];
        for (let j = 0; j < 8; j++) V[o + j] = V[A + j] + (V[B + j] - V[A + j]) * f[l];
        for (let j = 0; j < 3; j++) P[3 * e + j] = V[o + j];
      }
    }
  };
  // which triangles of the room and of the disc lie near a place
  const CELL = 0.3,
    key = (x, y) => Math.floor(x / CELL) + 1000 * Math.floor(y / CELL),
    maps = [new Map(), new Map()];
  for (let e = 0; e < T0.length; e += 3) {
    const [a, b, c] = [T0[e], T0[e + 1], T0[e + 2]],
      m = maps[+D.own[a]],
      xs = [a, b, c].map(i => Math.floor(X[2 * i] / CELL)),
      ys = [a, b, c].map(i => Math.floor(X[2 * i + 1] / CELL));
    for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
      for (let j = Math.min(...ys); j <= Math.max(...ys); j++) {
        const k = i + 1000 * j;
        m.has(k) ? m.get(k).push(e) : m.set(k, [e]);
      }
  }
  // Where a place of the room lies on the sheet, and the images of a step to the right and a step up
  const lay = (x, y) => {
    const dx = x - C,
      r = Math.hypot(dx, y),
      disc = r < (RI + RO) / 2,
      p = disc ? dx * cos + y * sin : x,
      q = disc ? y * cos - dx * sin : y;
    for (const e of maps[+disc].get(key(p, q)) || []) {
      const [a, b, c] = [T0[e], T0[e + 1], T0[e + 2]],
        ux = X[2 * b] - X[2 * a],
        uy = X[2 * b + 1] - X[2 * a + 1],
        vx = X[2 * c] - X[2 * a],
        vy = X[2 * c + 1] - X[2 * a + 1],
        m = ux * vy - uy * vx,
        wx = p - X[2 * a],
        wy = q - X[2 * a + 1],
        s = (wx * vy - wy * vx) / m,
        t = (ux * wy - uy * wx) / m;
      if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
      const O = [],
        U = [],
        W = [];
      for (let j = 0; j < 3; j++) {
        const A = P[3 * a + j],
          B = P[3 * b + j] - A,
          E = P[3 * c + j] - A,
          g = (B * vy - E * uy) / m, // along the axes of the disc or of the room
          h = (E * ux - B * vx) / m;
        O.push(A + s * B + t * E);
        U.push(disc ? g * cos - h * sin : g);
        W.push(disc ? g * sin + h * cos : h);
      }
      return [O, U, W];
    }
    if (r < RI - 0.05 || r > RO + 0.05) return null;
    // on the ring
    const on = (z, off, turn) => {
        const u = (((((z - turn) * N) / TAU) % N) + N) % N,
          i = Math.floor(u),
          A = 3 * (off + i),
          B = 3 * (off + ((i + 1) % N));
        return [0, 1, 2].map(j => P[A + j] + (P[B + j] - P[A + j]) * (u - i));
      },
      z = Math.atan2(y, dx),
      m = Math.max(0, Math.min(1, (r - RI) / (RO - RI))),
      mid = z => {
        const A = on(z, nr, angle),
          B = on(z, 0, 0);
        return A.map((a, j) => a + (B[j] - a) * m);
      },
      A = on(z, nr, angle),
      B = on(z, 0, 0),
      F = mid(z + 0.03),
      G = mid(z - 0.03),
      c = dx / r,
      n = y / r,
      U = [],
      W = [];
    for (let j = 0; j < 3; j++) {
      const a = (B[j] - A[j]) / (RO - RI),
        b = (F[j] - G[j]) / 0.06 / r;
      U.push(a * c - b * n);
      W.push(a * n + b * c);
    }
    return [mid(z), U, W];
  };
  return { V, T, build, lay, P };
};
if (typeof module != 'undefined') module.exports = Object.assign(Sheet, { Turning });
