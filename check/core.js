// Tests of the compiled core: the fields, the motion of balls in them, impacts, and the scenes built from all of it.
//
//   node check/core.js            all tests, about a minute
//   node check/core.js 3 4        only tests 3 and 4
//   PLAIN=1 node check/core.js    the same for the core in plain JavaScript
//
// Each line shows the largest error found and the limit for it. Lengths are in radii of the mouths. The program ends with an
// error if a limit is exceeded.
const fs = require('fs'),
  os = require('os'),
  { execFileSync } = require('child_process'),
  Field = (global.Field = require('../src/field.js')),
  Core = require('../src/core.js'),
  { add, sc, dot, cr, mv, turn, mul, rel, lab, wrap, angle, thru, thruV } = Field,
  C = Core(process.env.PLAIN ? require('../core/core.plain.js') : fs.readFileSync(__dirname + '/../core/core.wasm')),
  P = C.f64(C.ex.params(), 96),
  B = C.f64(C.ex.beads(), 16 * 420),
  LI = C.f64(C.ex.links(), 12 * 2600),
  IO = C.f64(C.ex.io(), 64),
  no = v => Math.hypot(...v),
  far = (a, b) => no(add(a, b, -1)),
  Z = [0, 0, 0],
  AXES = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ],
  SIZES = { 3: [4, 8], 4: [5, 10], 6: [7, 14] },
  solvers = {},
  solver = L => (solvers[L] ??= Field(L, ...SIZES[L])),
  chosen = process.argv.slice(2).map(Number);
let failed = 0;
const test = (n, name, f) => {
    if (chosen.length && !chosen.includes(n)) return;
    console.log(`\n${n}. ${name}`);
    f();
  },
  expect = (what, error, limit) => {
    const ok = error <= limit;
    if (!ok) failed++;
    console.log(`   ${what}: ${error.toExponential(1)}, limit ${limit.toExponential(1)}${ok ? '' : '   TOO LARGE'}`);
  },
  demand = (what, ok) => {
    if (!ok) (failed++, console.log(`   ${what}   MISSING`));
  };
let seed = 7;
const rnd = (a = 1) => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * a,
  vec = a => [rnd(a), rnd(a), rnd(a)],
  median = L => [...L].sort((a, b) => a - b)[L.length >> 1];

// One step of the core. balls: {x, v, m, r, part}, links: {a, b, len, w}, g and end: the mouths {c, Q, V, O} at its start and end
const step = ({ balls = [], links = [], g, end = g, T = 1 / 60, L = 4, G = Z, rim = 1e-4 }) => {
  P.fill(0);
  P.set([T, balls.length, links.length, C.door(solver(L), 0), 0, 0, ...G, 50, 50, 50, rim, 0.75, 1, 0.95]);
  g.forEach((a, k) => {
    const b = end[k];
    P.set([...a.c, ...a.Q, ...a.V, ...a.O, ...b.c, ...b.Q, ...b.V, ...b.O], 16 + 36 * k);
  });
  balls.forEach((b, i) => B.set([...b.x, ...b.v, b.m ?? 1, b.r ?? 1e-4, 0, 1, -1, b.part || 0, 0, 0, 0, 0], 16 * i));
  links.forEach((l, i) => {
    LI.set([l.a, l.b, l.len, 0.03, 0, 1, l.w.length, 0, 0, 0, 0, 0], 12 * i);
    LI.set(l.w, 12 * i + 7);
  });
  C.ex.step();
  links.forEach((l, i) => (l.w = Array.from(LI.slice(12 * i + 7, 12 * i + 7 + LI[12 * i + 6]))));
  balls.forEach((b, i) => {
    b.x = Array.from(B.slice(16 * i, 16 * i + 3));
    b.v = Array.from(B.slice(16 * i + 3, 16 * i + 6));
  });
  return P[88]; // passages
};
// Moves balls and links for the time T while the mouths follow `at`, a function of the time
const fly = ({ balls, links = [], at, T, rate = 60, ...o }) => {
  const s = { balls: balls.map(b => ({ ...b })), links: links.map(l => ({ ...l, w: [] })), passes: 0 };
  for (let i = 0; i < Math.round(T * rate); i++)
    s.passes += step({ ...s, ...o, g: at(i / rate), end: at((i + 1) / rate), T: 1 / rate });
  return s;
};
// Mouths that move and turn with constant V and O, starting from g
const gliding = g => t => g.map(q => ({ ...q, c: add(q.c, q.V, t), Q: mul(turn(q.O, t), q.Q) }));
// A and phi at the points X
const fields = ({ g, G = Z, L }, X) => {
  IO.set([...g.flatMap(q => [...q.c, ...q.Q]), ...g[0].V, ...g[1].V, ...g[0].O, ...g[1].O, ...G]);
  C.ex.test_build(C.door(solver(L), 0));
  return X.map(x => {
    IO.set(x);
    C.ex.test_at();
    return { A: Array.from(IO.slice(3, 6)), phi: IO[6] };
  });
};

const cube = (c, v, w, Q = turn([0.3, 0.2, 0.1], 1)) => {
    const h = 0.24,
      balls = [],
      links = [];
    for (let i = 0; i < 8; i++) {
      const r = mv(Q, [i & 1 ? h : -h, i & 2 ? h : -h, i & 4 ? h : -h]);
      balls.push({ x: add(c, r), v: add(v, cr(w, r)), m: 0.25, r: 0.065, part: 1 });
    }
    for (let i = 0; i < 8; i++)
      for (let j = i + 1; j < 8; j++) links.push({ a: i, b: j, len: far(balls[i].x, balls[j].x) });
    return { balls, links };
  },
  rope = (c, v) => {
    const balls = Array.from({ length: 12 }, (_, i) => ({ x: add(c, [0, 0, 0.17 * i]), v, m: 0.1, r: 0.055, part: 1 }));
    return { balls, links: balls.slice(1).map((_, i) => ({ a: i, b: i + 1, len: 0.17 })) };
  };

test(1, 'Fields of moving and turning mouths, against two independent solvers (check/independent)', () => {
  const refs = ['fields', 'astra'].map(n => JSON.parse(fs.readFileSync(`${__dirname}/independent/${n}.json`))),
    at = [
      { c: [-1.1, 0.2, -0.6], Q: turn([0.5, 0.3, 0], 1) },
      { c: [1.1, -0.2, 0.6], Q: turn([-0.4, 0.6, 0.5], 1) }
    ],
    X = [
      [0.3, 0.4, 0.2],
      [-1, 0.5, 0.5],
      [0.4, -1.5, 0.9],
      [2.5, 1, -1]
    ],
    // s: velocity of mouth 2 relative to mouth 1, and both angular velocities. The midpoint rests.
    moving = s => [-0.5, 0.5].map((e, k) => ({ ...at[k], V: sc(s.slice(0, 3), e), O: s.slice(3 + 3 * k, 6 + 3 * k) })),
    unit = Array.from({ length: 9 }, (_, m) => Array.from({ length: 9 }, (_, i) => +(i == m))),
    states = [
      unit[0],
      unit[5],
      unit[3].map((v, i) => v + unit[7][i]),
      [0.3, -0.7, 0.4, 0.5, 0.2, -0.6, -0.3, 0.8, 0.1]
    ];
  for (const [L, limit] of [
    [3, 3e-4],
    [4, 1e-4],
    [6, 5e-6]
  ]) {
    let a = 0,
      f = 0;
    unit.forEach((s, m) =>
      fields({ g: moving(s), L }, X).forEach((q, i) => refs.forEach(D => (a = Math.max(a, far(q.A, D.A[m][i])))))
    );
    states.forEach((s, j) =>
      fields({ g: moving(s), L }, X).forEach((q, i) =>
        refs.forEach(D => (f = Math.max(f, Math.abs(q.phi - D.phi[j][i]))))
      )
    );
    expect(`order ${L}, field A`, a, limit);
    expect(`order ${L}, potential phi`, f, limit);
  }
});

test(
  2,
  'The potential of gravity near resting mouths, against 100000 random walks from each point (check/wander.c)',
  () => {
    // In gravity G the potential is -G.H. H is the place x plus the mean of all jumps from mouth to mouth on a random walk from x.
    const bin = os.tmpdir() + '/wander',
      g = [
        { c: [-0.55, 0.15, -1.15], Q: turn([0.4, 0.3, 0], 1), V: Z, O: Z },
        { c: [0.55, -0.15, 1.15], Q: turn([-0.5, 0.7, 0.4], 1), V: Z, O: Z }
      ],
      X = [
        [0.25, 0.35, 0.15],
        [-0.45, 0.05, -0.85],
        [1.35, 0.15, 1.25]
      ],
      H = AXES.map(G => fields({ g, G, L: 6 }, X).map(q => -q.phi));
    execFileSync('gcc', ['-O3', '-o', bin, __dirname + '/wander.c', '-lm']);
    X.forEach((x, i) => {
      const o = execFileSync(bin, [...g.flatMap(q => [...q.c, ...q.Q]), ...x, 100000, i + 1])
          .toString()
          .trim()
          .split('\n'),
        off = o.map(l => l.split(' ').map(Number)).map(([mean, error], a) => Math.abs(H[a][i] - x[a] - mean) / error);
      expect(`point ${x}, difference in standard errors, largest of 3`, Math.max(...off), 3.5);
    });
  }
);

test(3, 'A ball near mouths that move and turn, against 288 Runge-Kutta steps with the solver in field.js', () => {
  const G = [0, 0, -3],
    w = 2.1,
    pose = t => [
      { c: [-1.4 + 0.3 * Math.sin(w * t), 0.1 * t, 0.2], Q: turn([0.3 + 0.8 * t, 0.5, 0.4 * Math.sin(t)], 1) },
      { c: [1.4, 0.2 + 0.2 * Math.cos(w * t), 0.1 * t * t], Q: turn([-0.6, 0.1 + 0.9 * t, 0.4], 1) }
    ],
    spin = (A, B, e) => {
      const M = mul(
        B,
        [0, 3, 6, 1, 4, 7, 2, 5, 8].map(i => A[i])
      );
      return sc([M[7] - M[5], M[2] - M[6], M[3] - M[1]], 0.5 / e);
    },
    at = (t, e = 1e-4) => {
      const [a, b] = [pose(t - e), pose(t + e)];
      return pose(t).map((q, k) => ({ ...q, V: sc(add(b[k].c, a[k].c, -1), 0.5 / e), O: spin(a[k].Q, b[k].Q, 2 * e) }));
    },
    full = (t, e = 1e-3) => {
      const [a, b] = [at(t - e), at(t + e)];
      return at(t).map((q, k) => ({
        ...q,
        a: sc(add(b[k].V, a[k].V, -1), 0.5 / e),
        dO: sc(add(b[k].O, a[k].O, -1), 0.5 / e)
      }));
    },
    angles = (g, x, old) => g.map((m, k) => (old ? old[k] + wrap(angle(rel(m, x)) - old[k]) : angle(rel(m, x)))),
    x0 = [-1.3, 0.2, 1.2],
    v0 = [0.1, 0, -1.2],
    T = 1.2,
    n = 288,
    h = T / n,
    F = solver(6);
  let x = x0,
    v = v0,
    a = angles(at(0), x),
    S0 = F.now(full(0), G, 0);
  const acc = (S, x, v) => {
    const q = F.field(S, x, angles(S.g, x, a));
    return add(add(q.g, G), cr(v, q.w), 2);
  };
  for (let i = 0; i < n; i++) {
    const t = i * h,
      Sm = F.now(full(t + h / 2), G, 0),
      S1 = F.now(full(t + h), G, 0),
      k1 = acc(S0, x, v),
      v2 = add(v, k1, h / 2),
      k2 = acc(Sm, add(x, v, h / 2), v2),
      v3 = add(v, k2, h / 2),
      k3 = acc(Sm, add(x, v2, h / 2), v3),
      v4 = add(v, k3, h),
      k4 = acc(S1, add(x, v3, h), v4),
      g = at(t + h);
    x = add(add(add(add(x, v, h / 6), v2, h / 3), v3, h / 3), v4, h / 6);
    v = add(add(add(add(v, k1, h / 6), k2, h / 3), k3, h / 3), k4, h / 6);
    a = angles(g, x, a);
    const k = a.findIndex(q => Math.abs(q) > Math.PI);
    if (k >= 0) {
      [x, v] = thruV(g, k, x, v);
      a = angles(g, x);
    }
    S0 = S1;
  }
  for (const [L, rate, limit] of [
    [4, 60, 1.5e-4],
    [6, 60, 1e-4],
    [6, 120, 5e-5]
  ]) {
    const s = fly({ balls: [{ x: x0, v: v0 }], at, T, rate, L, G });
    demand('one passage', s.passes == 1);
    expect(`order ${L}, ${rate} steps per second, place after ${T} s and one passage`, far(x, s.balls[0].x), limit);
  }
});

// Two mouths gliding apart without turning, and two mouths too far away to matter
const APART = [
    { c: [-2.2, 0, 0], Q: turn([0.2, 0.3, 0], 1), V: [0.4, 0.1, 0.3], O: Z },
    { c: [2.2, 0.1, 0.2], Q: turn([-0.4, 0.8, 0.3], 1), V: [-0.3, 0.1, -0.5], O: Z }
  ],
  AWAY = APART.map(q => ({ ...q, c: add(q.c, [0, 30, 0]), V: Z })),
  // Largest distance between the balls in an empty room and the balls at the gliding mouths. A ball in front of one mouth is at the
  // same place as a ball behind the other one.
  apart = (empty, near, T) => {
    const g = gliding(APART)(T);
    return Math.max(
      ...empty.balls.map(({ x }, i) => Math.min(...[x, thru(g, 0, x), thru(g, 1, x)].map(y => far(y, near.balls[i].x))))
    );
  };

test(4, 'Mouths gliding without turning: things in front of them and going through move as in an empty room', () => {
  const c = lab(APART[0], [0.05, -0.1, 1.3]),
    v = add(sc(add(APART[0].c, c, -1), 1.6), APART[0].V),
    T = 1.3;
  for (const [name, s, limit] of [
    ['ball', { balls: [{ x: c, v }], links: [] }, 1e-5],
    ['turning cube', cube(c, v, [1, 2, 0.5]), 1e-3],
    ['rope', rope(c, v), 1e-3]
  ]) {
    const near = fly({ ...s, at: gliding(APART), T });
    demand('passages', near.passes >= s.balls.length / 2);
    expect(
      `${name}, ${near.passes} passages, places after ${T} s`,
      apart(fly({ ...s, at: () => AWAY, T }), near, T),
      limit
    );
  }
});

test(5, 'Impacts: in the opening of a gliding mouth as in an empty room, on a gliding ring as on a resting one', () => {
  const T = 0.5,
    n = [2, 5, 8].map(i => APART[0].Q[i]),
    // Two things meet in the middle of mouth 0 after T / 2. The second one comes from behind mouth 0, so it comes out of mouth 1.
    meet = add(APART[0].c, APART[0].V, T / 2),
    v1 = add(APART[0].V, n, -1.2),
    v2 = add(add(APART[0].V, n, 0.9), [0.1, 0.05, 0]),
    a = { x: add(meet, v1, -T / 2), v: v1, m: 1, r: 0.13 },
    b = { x: add(add(meet, v2, -T / 2), [0.05, 0.04, 0]), v: v2, m: 2, r: 0.17 },
    // a cube with a corner ahead, 0.42 from its middle
    side = turn([1, -1, 0], Math.atan(Math.SQRT2)),
    corner = cube(add(a.x, n, 0.42), v1, Z, mul(APART[0].Q, side));
  for (const [name, s, limit] of [
    ['two balls', { balls: [a], links: [] }, 1e-4],
    ['corner of a cube and ball', corner, 1e-3]
  ]) {
    const [x, v] = thruV(APART, 0, b.x, b.v),
      empty = fly({ ...s, balls: [...s.balls, b], at: () => AWAY, T, rim: 0.065 }),
      near = fly({ ...s, balls: [...s.balls, { ...b, x, v }], at: gliding(APART), T, rim: 0.065 });
    demand('impact', far(empty.balls.at(-1).x, add(b.x, b.v, T)) > 0.05);
    expect(`${name} meeting in the opening, places ${T / 2} s later`, apart(empty, near, T), limit);
  }
  for (const k of [0, 1]) {
    const x = lab(APART[k], [1.5, 0.05, 0.02]),
      v = sc(add(lab(APART[k], [1, 0, 0]), x, -1), 2.5),
      V = APART[k].V,
      go = (s, V) => {
        const g = APART.map((q, j) => ({ ...q, V: j == k ? V : Z }));
        return fly({ ...s, balls: s.balls.map(b => ({ ...b, v: add(b.v, V) })), at: gliding(g), T, rim: 0.065 }).balls;
      };
    for (const [name, s, limit] of [
      ['ball', { balls: [{ x, v, r: 0.13 }], links: [] }, 1e-4],
      ['cube', cube(add(x, add(x, APART[k].c, -1), 0.2), v, [0, 1, 1]), 1e-3]
    ]) {
      const rest = go(s, Z),
        glide = go(s, V);
      demand(
        'impact',
        rest.some((q, i) => far(q.v, s.balls[i].v) > 0.5)
      );
      expect(
        `${name} on ring ${k + 1}, places relative to the ring`,
        Math.max(...rest.map((q, i) => far(add(q.x, V, T), glide[i].x))),
        limit
      );
    }
  }
});

test(6, 'Symmetries, 12 random throws between mouths that move and turn, places after 1 s', () => {
  const T = 1,
    off = {},
    note = (name, a, b) => (off[name] ??= []).push(far(a, b));
  let passes = 0;
  for (let k = 0; k < 12; k++) {
    const g = [-1.3, 1.3].map(e => ({ c: add([e, 0, 0], vec(0.2)), Q: turn(vec(1), 1), V: vec(0.4), O: vec(1) })),
      x = lab(g[0], [rnd(0.5), rnd(0.5), 1]),
      v = add(sc(add(g[0].c, x, -1), 2), vec(0.2)),
      go = (g, x, v, { G = [0, 0, 0], m = 1 } = {}) => {
        const s = fly({ balls: [{ x, v, m }], at: gliding(g), T, G });
        passes += s.passes;
        return s.balls[0];
      },
      a = go(g, x, v),
      R = turn(vec(1), 1),
      U = vec(1),
      G = vec(3),
      turned = g.map(q => ({ c: mv(R, q.c), Q: mul(R, q.Q), V: mv(R, q.V), O: mv(R, q.O) })),
      back = gliding(g)(T).map(q => ({ ...q, V: sc(q.V, -1), O: sc(q.O, -1) }));
    note('mouths swapped', go([g[1], g[0]], x, v).x, a.x);
    note('a ball 1000 times heavier', go(g, x, v, { m: 1000 }).x, a.x);
    note(
      'mouths, ball and gravity turned',
      go(turned, mv(R, x), mv(R, v), { G: mv(R, G) }).x,
      mv(R, go(g, x, v, { G }).x)
    );
    note(
      'the same speed added to everything',
      go(
        g.map(q => ({ ...q, V: add(q.V, U) })),
        x,
        add(v, U)
      ).x,
      add(a.x, U, T)
    );
    note('played backwards', go(back, a.x, sc(a.v, -1)).x, x);
  }
  demand('passages', passes > 60);
  const limits = [
    [1e-9, 1e-7],
    [1e-12, 1e-12],
    [1e-6, 1e-5],
    [1e-9, 1e-7],
    [2e-5, 2e-4]
  ];
  Object.entries(off).forEach(([name, L], i) => {
    expect(`${name}, median`, median(L), limits[i][0]);
    expect(`${name}, largest`, Math.max(...L), limits[i][1]);
  });
});

test(7, 'Energy of a ball falling through resting mouths again and again', () => {
  const G = [0, 0, -3];
  for (const tilt of [0, 0.06]) {
    const g = [
        { c: [0, 0, -1.4], Q: turn([tilt, 0, 0], 1), V: Z, O: Z },
        { c: [0, 0, 1.4], Q: mul(turn([0, tilt, 0], 1), [0, -1, 0, 1, 0, 0, 0, 0, 1]), V: Z, O: Z }
      ],
      F = solver(6),
      S = F.now(
        g.map(q => ({ ...q, a: Z, dO: Z })),
        G,
        0
      ),
      ball = { x: [0.1, 0.05, 0.9], v: [0, 0, -1.5] },
      energy = () => dot(ball.v, ball.v) / 2 + F.field(S, ball.x, F.angles(S, ball.x)).pot - dot(G, ball.x),
      first = energy();
    let off = 0,
      passes = 0,
      most = 0;
    for (let i = 0; i < 3600 && Math.abs(ball.x[2]) < 6; i++) {
      passes += step({ balls: [ball], g, G });
      off = Math.max(off, Math.abs(energy() - first));
      most = Math.max(most, dot(ball.v, ball.v) / 2);
    }
    demand('passages', passes > 5);
    expect(
      `mouths tilted by ${tilt}, ${passes} passages, energy, as a part of the largest kinetic energy`,
      off / most,
      1e-3
    );
  }
});

test(8, 'Rods: four balls connected by short rods move like one ball, and a cube in an empty room keeps turning', () => {
  const g = [
      { c: [-1.3, 0, 0], Q: turn([0.2, 0.3, 0], 1), V: [0.4, 0, 0], O: [0.3, 0.2, 0.1] },
      { c: [1.3, 0.1, 0.2], Q: turn([-0.4, 0.2, 0.3], 1), V: [-0.4, 0.1, 0], O: [0, 0.4, -0.2] }
    ],
    x = lab(g[0], [0.2, -0.1, 1.2]),
    v = add(sc(add(g[0].c, x, -1), 1.5), [0.1, 0.1, 0]),
    go = s => fly({ ...s, at: gliding(g), T: 1.2, G: [0, 0, -2], rim: 1e-9 }),
    one = go({ balls: [{ x, v }] }).balls[0];
  for (const [size, limit] of [
    [0.08, 5e-4],
    [0.02, 5e-4]
  ]) {
    const balls = [
        [1, 1, 1],
        [1, -1, -1],
        [-1, 1, -1],
        [-1, -1, 1]
      ].map(q => ({ x: add(x, q, size / 2), v, m: 0.25, r: 1e-9, part: 1 })),
      links = [
        [0, 1],
        [0, 2],
        [0, 3],
        [1, 2],
        [1, 3],
        [2, 3]
      ].map(([a, b]) => ({ a, b, len: size * Math.SQRT2 })),
      s = go({ balls, links });
    demand('passages', s.passes >= 4);
    expect(
      `rods of ${(size * Math.SQRT2).toFixed(3)}, place of the middle`,
      far(
        s.balls.reduce((m, b) => add(m, b.x, 0.25), Z),
        one.x
      ),
      limit
    );
  }
  for (const [w, limit] of [
    [2, 5e-4],
    [4, 3e-3]
  ]) {
    const T = 1.3,
      axis = sc([0.6, 0.5, 0.62], 1 / no([0.6, 0.5, 0.62])),
      s = cube(Z, Z, sc(axis, w)),
      end = fly({ ...s, at: () => AWAY, T }).balls;
    expect(
      `cube turning at ${w} radians per second, places of the corners after ${T} s`,
      Math.max(...end.map((b, i) => far(b.x, mv(turn(axis, w * T), s.balls[i].x)))),
      limit
    );
  }
});

test(9, 'A cube slides on the floor with dry friction 0.5', () => {
  const v = [1.5, 0.8, 0],
    g = 9.8,
    c = [0, 0, -50 + 0.24 + 0.065],
    T = 1,
    end = fly({ ...cube(c, v, Z, [1, 0, 0, 0, 1, 0, 0, 0, 1]), at: () => AWAY, T, G: [0, 0, -g] }).balls,
    middle = end.reduce((s, b) => add(s, b.x, 1 / 8), Z),
    path = dot(v, v) / g; // v v / (2 mu g)
  demand('rest', no(end[0].v) < 0.01);
  expect('place where it stops', far(middle, add(c, v, path / no(v))), 0.03);
});

const scene = id => {
  const { mk, LIB } = require('../src/load.js'),
    W = mk();
  W.clear();
  LIB.find(s => s.id == id).set(W);
  W.begin();
  return W;
};

test(
  10,
  'A portal stops 0.45 below one cube, halfway over one, and 0.45 above one: they leave with 81%, 50% and 22% of its speed',
  () => {
    const W = scene('stop');
    while (W.t < 2.05) W.step(1 / 60);
    const parts = [...new Set(W.balls.map(b => b.part))];
    [81, 50, 22].forEach((p, i) => {
      const L = W.balls.filter(b => b.part == parts[i]),
        v = (100 * no(L.reduce((s, b) => add(s, b.v, 1 / L.length), Z))) / 1.7;
      expect(`cube ${i + 1}, ${v.toFixed(1)}%, differs from ${p}% by`, Math.abs(v - p), 0.6);
    });
  }
);

test(11, 'All scenes for 20 s: rods keep their length, nothing breaks, no wild speeds, and all dominoes fall', () => {
  for (const { id } of require('../src/load.js').LIB) {
    const W = scene(id);
    let fast = 0,
      long = 0,
      lost = 0,
      ms = 0;
    for (let i = 0; i < 1200; i++) {
      const t = performance.now();
      W.step(1 / 60);
      ms += performance.now() - t;
      for (const b of W.balls) {
        fast = Math.max(fast, no(b.v));
        if (!b.x.every(Number.isFinite) || no(b.x) > 12) lost++;
      }
      if (i % 10 == 0)
        for (const l of W.links)
          if (!l.slack && !l.a.gone) long = Math.max(long, Math.abs(far(W.seen(l.w, l.b.x), l.a.x) / l.len - 1));
    }
    // a standing domino reaches up to -3.3
    const high = W.balls.filter(b => b.part && b.x[2] > -3.45).length,
      ok = !lost && fast < 25 && long < 0.12 && (id != 'dominoes' || !high);
    if (!ok) failed++;
    console.log(
      `   ${id.padEnd(10)} fastest ${fast.toFixed(1).padStart(5)}, rods off by ${(100 * long).toFixed(1).padStart(4)}%, ${(ms / 1200).toFixed(2)} ms per step${ok ? '' : '   BROKEN'}`
    );
  }
});

console.log(failed ? `\n${failed} limits exceeded` : '\nAll within the limits');
process.exitCode = failed ? 1 : 0;
