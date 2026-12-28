// Simulation of a room with a portal, balls, ropes, wheels and the fingers that move them.
//
// Mouth 0 is orange and mouth 1 is blue. The partner of mouth k is k^1.
//
// A body has passed through the portal when its angle around a rim crosses the angle of the door. The angle of the
// door is a free choice, so setDoor moves the door out of the way of solid objects.
//
// This file moves the mouths along their paths, turns fingers into forces, and keeps the scenes, trails and saved
// states. The compiled core (core/, loaded by core.js) moves balls, beads and rods in the fields of the mouths and
// handles their contacts.
const World = (fields, core) => {
  const { dot, cr, add, sc, mv, tv, mt, rel, lab, thru, thruV, turn, mul, angle, wrap } = Field,
    no = v => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  const BALL = 0.13,
    RIM = 0.065,
    ROOM = [4.4, 3.4, 4.3],
    DT = 1 / 240,
    PI = Math.PI,
    z3 = () => [0, 0, 0],
    I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const cap = (v, m) => {
    const n = no(v);
    return n > m ? sc(v, m / n) : v;
  };
  const W = {
    fields, // two solvers for the fields of the mouths, the second one finer
    mouths: [],
    cut: 0,
    balls: [],
    links: [],
    bars: [],
    wheels: [],
    hands: new Map(),
    jam: 0, // how long two resting mouths have blocked each other
    G: [0, 0, -3],
    t: 0,
    onpass: null,
    still: false,
    gap: 9,
    ROOM,
    BALL,
    RIM,
    bounce: 0.95,
    emitters: [],
    bend: 0, // the wanted bulge as an angle: 0 for a flat door, PI / 2 for a half-sphere
    phase: 0,
    speed: 1,
    // properties of the world
    wall: 0.75, // bounciness of the walls
    rub: 1, // friction on the floor
    air: 0, // air resistance
    calm: true, // false for the same gravity everywhere, as in the games
    onhit: null,
    frame: 0, // 1 for a view that turns with the mouths
    near: false // the rims are close together, and the finer solver is in use
  };
  // Motion of a mouth. wheel, tumble and turn are rotation rates around its own axis, around its diameter and around the
  // vertical. orbit is the rate of circling the middle of the room. slide moves it to and fro by `amp` along `dir`, with
  // `sharp` between 0 (smooth) and 1 (sudden turns). prog names a path in PATHS.
  const STILL = {
    wheel: 0,
    tumble: 0,
    turn: 0,
    orbit: 0,
    slide: 0,
    amp: 0,
    dir: [0, 0, 1],
    sharp: 0,
    prog: '',
    pace: 1, // speed of the path `prog`
    depth: 0 // how far `drop` falls, 0 for down to the floor
  };
  W.STILL = STILL;
  const place = (c, Q) => ({
    c,
    V: z3(),
    a: z3(),
    Q,
    O: z3(),
    dO: z3(),
    on: true, // the mouth is exactly on its path
    dragged: false, // a finger moves the path, and the motion waits
    go: 1, // 0 while the motion waits
    goal: { c: c.slice(), Q: Q.slice() },
    T: { c: c.slice(), V: z3(), Q: Q.slice(), O: z3() }, // the goal after smoothing
    motion: { ...STILL },
    at: { wheel: 0, tumble: 0, turn: 0, orbit: 0, slide: 0, amp: 0, prog: 0 },
    rate: { wheel: 0, tumble: 0, turn: 0, orbit: 0, slide: 0 }
  });
  // Passage through the portal.
  // Angle of the point x around the rim of mouth k, measured from the door, in the interval (-pi, pi).
  const phase = (g, cut, k, x) => wrap(angle(rel(g[k], x)) - cut);
  // Lists the doors crossed on a short path from x0 to x1 while the mouths move from g0 to g1 and the doors turn from the angle
  // c0 to c1. All passages in the simulation are detected here.
  const doors = (x0, x1, g0, g1, c0, c1) => {
    const w = [],
      // the angles around both rims, followed along the path. A door is passed when one of them is more than pi away from c1
      ang = [0, 1].map(k => {
        const a = phase(g0, c0, k, x0) + c0;
        return a + wrap(angle(rel(g1[k], x1)) - a);
      });
    while (w.length < 4) {
      // turning doors sweep over a point in the order of the angles, so the greatest one counts first
      const k = +(Math.abs(ang[1] - c1) > Math.abs(ang[0] - c1)),
        at = ang[k];
      if (Math.abs(at - c1) <= PI) break;
      const turn = at > c1 ? -2 * PI : 2 * PI;
      w.push(k);
      x1 = thru(g1, k, x1);
      ang[k ^ 1] = at + turn;
      const a = angle(rel(g1[k], x1));
      ang[k] = a + 2 * PI * Math.ceil((Math.min(at, at + turn) - a) / (2 * PI));
    }
    return w;
  };
  // Hands and ropes store their path through the portal as a list of mouths: the path enters w[0], leaves at its
  // partner, enters w[1] and so on. tidy removes an entry followed directly by its reversal.
  const tidy = w => {
    for (let i = 0; i < w.length - 1;)
      if (w[i + 1] == (w[i] ^ 1)) {
        w.splice(i, 2);
        i = Math.max(0, i - 1);
      } else i++;
    return w;
  };
  const along = (g, w, x) => {
      for (const k of w) x = thru(g, k, x);
      return x;
    },
    seen = (g, w, x) => {
      for (let i = w.length; i--;) x = thru(g, w[i] ^ 1, x);
      return x;
    };
  W.seen = (w, x) => seen(W.mouths, w, x);
  W.along = (w, x) => along(W.mouths, w, x);
  // Doors crossed by the straight way from x0 to x1 in room coordinates, while the mouths move from g0 to their present places.
  W.cross = (x0, x1, g0 = W.mouths) => doors(x0, x1, g0, W.mouths, W.fieldCut, W.fieldCut);
  // The same for the coordinates of the present doors
  W.crossed = (x0, x1) => doors(x0, x1, W.mouths, W.mouths, W.cut, W.cut);
  // The walls and everything else that is fixed in the room is given in room coordinates, where the doors are the flattest ones
  // (angle W.fieldCut). Bodies are given in the coordinates that belong to the present doors (angle W.cut). The two differ only
  // for places between the flattest door and the present one. `into` lists the doors that lead from the room coordinates x to
  // the present ones, and `out` those that lead back: W.along(W.into(x), x) is the same place in the present coordinates.
  W.into = x => doors(x, x, W.mouths, W.mouths, W.fieldCut, W.cut);
  W.out = x => doors(x, x, W.mouths, W.mouths, W.cut, W.fieldCut);
  // Maps a point or a direction through the door k.
  // The same way backwards
  const back = w => w.map(k => k ^ 1).reverse(),
    alongV = (w, x, v) => {
      for (const k of w) [x, v] = thruV(W.mouths, k, x, v);
      return [x, v];
    };
  // The place and the velocity of a bead in room coordinates
  W.room = b => alongV(W.out(b.x), b.x, b.v);
  // Moves a bead a little, to the place x and the velocity v in room coordinates.
  const nudge = (b, x, v) => {
    const y = b.x;
    [b.x, b.v] = alongV(back(W.out(y)), x, v);
    step1(b, y, W.mouths, W.mouths);
  };
  // Gives all beads in room coordinates and lets the doors be the flattest ones, until setDoor bends them again. g: the mouths
  // to which the present velocities of the beads belong
  const flatten = (g = W.mouths) => {
    if (W.cut == W.fieldCut) return;
    for (const b of W.balls) step1(b, b.x, g, g, W.cut, W.fieldCut);
    W.cut = W.fieldCut;
  };
  // The doors between the ends of a link, in room coordinates
  const between = l =>
    W.cut == W.fieldCut ? l.w : tidy([...back(W.out(l.a.x)), ...l.w, ...W.out(l.b.x)]);
  W.pass = (k, x) => thru(W.mouths, k, x);
  W.passDir = (k, u) => mv(W.mouths[k ^ 1].Q, tv(W.mouths[k].Q, u));
  W.endMoved = (w, k, first) => endMoved(w, k, first);
  // Updates the stored path of a rope segment or hand when one of its ends passes through a door.
  const endMoved = (w, k, first) => {
    if (first) w.unshift(k ^ 1);
    else w.push(k);
    tidy(w);
  };
  const passed = (b, k) => {
    b.w0.push(k);
    (b.new ||= []).push(k);
    b.pend = tidy([...b.pend, k]);
    // a finger pulls the ball on from the other side of the door
    for (const h of W.hands.values())
      if (h.b === b) {
        h.w = tidy([...h.w, k]);
        h.T = thru(W.mouths, k, h.T);
        h.Tv = mv(W.mouths[k ^ 1].Q, tv(W.mouths[k].Q, h.Tv));
      }
    if (W.onpass) W.onpass(b, k);
  };
  const passBall = (b, k, g) => {
    passed(b, k);
    [b.x, b.v] = thruV(g, k, b.x, b.v);
    for (const l of W.links) {
      if (l.a === b) endMoved(l.w, k, true);
      if (l.b === b) endMoved(l.w, k, false);
    }
  };
  // A trail is a line of marks left in space. A mark holds its place x, the time t, the speed v of the ball, the length s of
  // the way of the ball up to it, and the doors w passed since the mark before it. `pend` are the doors passed since the last
  // mark. A ball leaves a mark after about 0.12 of its way, or after 0.05 s if it is fast, and at every bounce.
  //
  // Space drifts with the velocity -A near a moving portal, and carries the marks along. They pass through doors like
  // everything else, or a door passes over them. The line between two marks remains, so a trail never breaks.
  let turnNo = 0;
  const drift = (b, i, A, B, T) => {
    const L = b.trail;
    if (!L.length) return;
    if ((turnNo + i) % 4 == 0 || !L[0].u) {
      W.fieldsAt(L.map(p => p.x)).forEach((q, i) => {
        const m = no(q.A);
        L[i].u = sc(q.A, m > 6 ? -6 / m : -1);
      });
    }
    L.forEach((p, n) => {
      const x = add(p.x, p.u || L[n - 1]?.u || z3(), T),
        far = B.every(g => no(add(x, g.c, -1)) > 1.6),
        w = far ? [] : doors(p.x, x, A, B, W.cut, W.cut);
      p.x = x;
      for (const k of w) {
        p.x = thru(B, k, p.x);
        p.w = tidy([...p.w, k]);
        if (L[n + 1]) L[n + 1].w = tidy([k ^ 1, ...L[n + 1].w]);
        else b.pend = tidy([k ^ 1, ...b.pend]);
      }
    });
  };
  const leave = (b, i, moving, A, B, T) => {
    if (moving) drift(b, i, A, B, T);
    const L = b.trail,
      v = no(b.v),
      v0 = no(b.v0 || b.v);
    b.run = (b.run || 0) + v * T;
    if (
      !L.length ||
      b.run - L.at(-1).s > Math.max(0.12, 0.05 * v) ||
      (!b.w0.length && v0 > 0.3 && dot(b.v, b.v0) < 0.97 * v * v0)
    ) {
      L.push({ x: b.x, t: W.t, v, s: b.run, w: b.pend });
      b.pend = [];
    }
    b.v0 = b.v;
    while (L.length > 1 && W.t - L[1].t > b.tail * (W.long || 1)) L.shift();
    // a ball at rest: its old mark goes when the ball has been there for the life of the trail
    if (L.length == 1 && W.t - L[0].t > b.tail * (W.long || 1) && !b.pend.length)
      L[0] = { ...L[0], x: b.x, t: W.t, v, s: b.run };
  };
  // Calls `draw` with everything put back by the time d, at most one step.
  W.back = (d, draw) => {
    if (!(d > 1e-5)) return draw();
    const M = W.mouths,
      g1 = M.map(g => ({ ...g })),
      old = [
        M.map(g => [g.c, g.Q]),
        W.balls.map(b => [b.x, b.pend]),
        W.links.map(l => l.w),
        W.wheels.map(H => H.th),
        W.t
      ],
      f = Math.min(1, d / W.lastStep);
    W.t -= d;
    for (const g of M) {
      g.c = add(g.c, g.V, -d);
      g.Q = mul(turn(g.O, -d), g.Q);
    }
    for (const l of W.links) l.w = l.w.slice();
    for (const b of W.balls) {
      const y = b.w0.length ? add(b.x, b.v, -d) : add(b.x, add(b.x0, b.x, -1), f),
        w = b.w0.length ? doors(b.x, y, g1, M, W.cut, W.cut) : [];
      b.x = y;
      for (const k of w) {
        b.x = thru(M, k, b.x);
        b.pend = tidy([...b.pend, k]);
        for (const l of W.links) {
          if (l.a === b) endMoved(l.w, k, true);
          if (l.b === b) endMoved(l.w, k, false);
        }
      }
    }
    for (const H of W.wheels) H.th -= H.w * d;
    try {
      draw();
    } finally {
      M.forEach((g, k) => ([g.c, g.Q] = old[0][k]));
      W.balls.forEach((b, i) => ([b.x, b.pend] = old[1][i]));
      W.links.forEach((l, i) => (l.w = old[2][i]));
      W.wheels.forEach((H, i) => (H.th = old[3][i]));
      W.t = old[4];
    }
  };
  const step1 = (b, x0, g0, g1, c0 = W.cut, c1 = W.cut) => {
    const w = doors(x0, b.x, g0, g1, c0, c1);
    for (const k of w) passBall(b, k, g1);
    return w.length;
  };
  // Position of the door.
  const ringPts = Array.from({ length: 40 }, (_, i) => [Math.cos((i * PI) / 20), Math.sin((i * PI) / 20), 0]),
    few = ringPts.filter((_, i) => i % 2 == 0),
    MARGIN = 0.5;
  // Chooses the door from the complex points p = centre + i radius normal of the two mouths. W = (p2 - p1)^2 and V
  // = (p2 - p1*)^2. The rims are linked for |W| + |V| < 4. The door has the most room at minus half the phase of
  // W. `room` is the free angle on each side of this position. Within it, bestCut returns the flattest door with a
  // fixed margin.
  // `aim` is the wanted angle of the door: 0 for a flat door, -PI / 2 for a half-sphere.
  const bestCut = ([a, b], aim) => {
    const n = q => [q.Q[2], q.Q[5], q.Q[8]],
      D = add(b.c, a.c, -1),
      N = add(n(b), n(a), -1),
      M = add(n(b), n(a)),
      d = dot(D, D),
      W = [d - dot(N, N), 2 * dot(D, N)],
      V = [d - dot(M, M), 2 * dot(D, M)],
      u = Math.hypot(...W) / 4,
      v = Math.hypot(...V) / 4,
      s = u + v,
      c = u - v,
      mid = -Math.atan2(W[1], W[0]) / 2,
      room =
        PI -
        Math.atan(Math.sqrt(Math.max(0, 1 - c * c) / Math.max(1e-9, s * s - 1))) -
        Math.abs(Math.atan2(V[1], V[0])) / 2,
      f = Math.max(0, room - MARGIN - RIM);
    return Math.max(mid - f, Math.min(mid + f, aim));
  };
  const setDoor = () => {
    const g = W.mouths,
      c0 = W.cut,
      step = PI / 40, // the solver has a table for every step of the angle
      best = aim => Math.round(bestCut(g, aim) / step) * step,
      flat = best(0),
      c1 = W.bend ? best(-W.bend) : flat;
    W.fieldCut = flat;
    if (c1 == c0) return false;
    W.cut = c1;
    for (const b of W.balls) step1(b, b.x, g, g, c0, c1);
    return true;
  };
  // Setup of a scene.
  W.clear = () => {
    W.mouths = [place([0, 0, -1.4], I.slice()), place([0, 0, 1.4], [0, -1, 0, 1, 0, 0, 0, 0, 1])];
    W.cut = W.fieldCut = 0;
    W.hands.clear();
    W.balls = [];
    W.links = [];
    W.wheels = [];
    W.bars = [];
    W.emitters = [];
    W.phase = 0;
    W.t = 0;
    W.wasMoving = true;
    W.wires = null;
    Object.assign(W, {
      near: false,
      gap: 9,
      jam: 0,
      speed: 1,
      bounce: 0.95,
      wall: 0.75,
      rub: 1,
      air: 0,
      calm: true,
      frame: 0,
      G: [0, 0, -3]
    });
  };

  // Adds a round column around the place c on the floor. Fixed balls that are not drawn make it solid, and they go through a
  // portal with it.
  W.pedestal = (c, top) => {
    const N = [-0.31, -0.155, 0.155, 0.31],
      floor = -ROOM[2];
    W.bars.push({ a: [...c, floor], b: [...c, top + 0.055], r: 0.42, column: true, colour: [0.2, 0.25, 0.27] });
    for (const x of N)
      for (const y of N)
        for (let z = top; z > floor + 0.1; z -= 0.28) {
          const at = [c[0] + x, c[1] + y, z];
          if (z == top || Math.max(Math.abs(x), Math.abs(y)) > 0.3) W.ball(at, z3(), 1, { r: 0.09, pin: true, foot: [at[0], at[1], floor], top: at });
        }
  };
  W.setMouth = (k, c, Q) => {
    W.mouths[k] = place(c.slice(), (Q || I).slice());
    return W.mouths[k];
  };
  W.move = (k, o) => Object.assign(W.mouths[k].motion, o);
  let ids = 0;
  W.ball = (x, v, hue = 1, o = {}) => {
    const b = {
      x: x.slice(),
      v: v.slice(),
      hue,
      id: ++ids,
      trail: [],
      x0: x,
      pend: [],
      w0: [],
      size: 0,
      gone: false,
      rest: 0,
      r: BALL,
      w: 1, // mass, 1 for an ordinary ball
      in: true,
      tail: 1.1,
      ...o
    };
    if (!x.every((c, d) => Math.abs(c) <= ROOM[d] - b.r)) b.in = false;
    W.balls.push(b);
    return b;
  };
  // Adds a link keeping two beads at a fixed distance. w lists the doors on the path from a to b.
  W.link = (a, b, len, o = {}) => {
    const l = { a, b, len, w: [], r: 0.04, hue: a.hue, show: true, ...o };
    W.links.push(l);
    return l;
  };
  // Mouths.
  // The rotation vector from Q0 to Q1, divided by T.
  const spinOf = (Q0, Q1, T) => {
    const M = mt(Q1, Q0),
      v = [(M[7] - M[5]) / 2, (M[2] - M[6]) / 2, (M[3] - M[1]) / 2],
      s = no(v),
      c = (M[0] + M[4] + M[8] - 1) / 2,
      a = Math.atan2(s, c);
    return s < 1e-12 ? z3() : sc(v, a / s / T);
  };
  // Removes the rounding errors from a rotation.
  const square = Q => {
    const q = i => [Q[i], Q[3 + i], Q[6 + i]];
    let n = q(2);
    n = sc(n, 1 / no(n));
    let x = add(q(0), n, -dot(q(0), n));
    x = sc(x, 1 / no(x));
    const y = cr(n, x);
    return [x[0], y[0], n[0], x[1], y[1], n[1], x[2], y[2], n[2]];
  };
  // Whether mouth k has a programmed motion.
  W.driven = k => {
    const m = W.mouths[k].motion;
    return !!(m.wheel || m.tumble || m.turn || m.orbit || (m.slide && m.amp) || m.prog);
  };
  // Paths of the scenes: offset of the centre and rotation, as functions of the phase.
  const PATHS = {},
    R = (u, a) => turn(sc(u, 1 / no(u)), a);
  W.PATHS = PATHS;
  // Position and rotation of mouth k on its path, `e` seconds from now.
  const pose = (k, e) => {
    const g = W.mouths[k],
      m = g.motion,
      A = g.at,
      r = g.rate,
      s = W.speed,
      T = g.T,
      s1 = s * g.go,
      a = n => A[n] + r[n] * s1 * e;
    let c = add(T.c, T.V, e),
      Q = no(T.O) ? mul(turn(T.O, e), T.Q) : T.Q;
    if (A.wheel || r.wheel) Q = mul(Q, R([0, 0, 1], a('wheel')));
    if (A.tumble || r.tumble) Q = mul(Q, R([1, 0, 0], a('tumble')));
    if (A.turn || r.turn) Q = mul(R([0, 0, 1], a('turn')), Q);
    if (m.prog && PATHS[m.prog]) {
      const p = PATHS[m.prog](A.prog + s1 * (m.pace ?? 1) * e, m.depth || Math.max(0.3, T.c[2] + ROOM[2] - 0.08));
      c = add(c, p.c);
      if (p.R) Q = mul(p.R, Q);
    }
    if (A.amp > 1e-4) {
      const n = 0.999 * Math.min(1, m.sharp) + 1e-3;
      c = add(c, m.dir, (A.amp * Math.asin(n * Math.sin(a('slide')))) / Math.asin(n));
    }
    if (A.orbit || r.orbit) {
      const q = R([0, 0, 1], a('orbit'));
      c = mv(q, c);
      Q = mul(q, Q);
    }
    return { c: c.map((v, d) => Math.max(0.06 - ROOM[d], Math.min(ROOM[d] - 0.06, v))), Q };
  };
  W.pose = pose;
  // The path with its velocities and accelerations.
  const path = k => {
    const e = 1e-3,
      f = 8e-3,
      p = pose(k, 0),
      A = pose(k, -e),
      B = pose(k, e),
      C = pose(k, -f),
      D = pose(k, f),
      O = spinOf(A.Q, B.Q, 2 * e);
    return {
      c: p.c,
      Q: p.Q,
      V: sc(add(B.c, A.c, -1), 0.5 / e),
      O,
      a: sc(add(add(D.c, C.c), p.c, -2), 1 / f / f),
      dO: sc(add(spinOf(p.Q, D.Q, f), spinOf(C.Q, p.Q, f), -1), 1 / f)
    };
  };
  // Puts a mouth exactly on its path.
  const drive = k => {
    const e = 1e-3,
      p = pose(k, 0),
      A = pose(k, -e),
      B = pose(k, e),
      still = !W.driven(k) && !no(W.mouths[k].T.V) && !no(W.mouths[k].T.O);
    Object.assign(W.mouths[k], {
      c: p.c,
      Q: p.Q.slice(),
      V: still ? z3() : sc(add(B.c, A.c, -1), 0.5 / e),
      O: still ? z3() : spinOf(A.Q, B.Q, 2 * e),
      a: z3(),
      dO: z3()
    });
  };
  // Advances the clocks of the motions. Rates and distances change gradually.
  const clocks = h => {
    W.phase += W.speed * h;
    const s = 1 - Math.exp(-h / 0.2),
      t = 1 - Math.exp(-h / 0.022);
    for (const g of W.mouths) {
      const { motion: m, at: A, rate: r, T, goal } = g;
      g.go += (!g.dragged - g.go) * t;
      if (Math.abs(!g.dragged - g.go) < 1e-3) g.go = +!g.dragged;
      for (const n in r) {
        r[n] += (m[n] - r[n]) * s;
        if (Math.abs(m[n] - r[n]) < 1e-3) r[n] = m[n];
        A[n] += r[n] * W.speed * g.go * h;
      }
      A.amp += (m.amp - A.amp) * s;
      if (Math.abs(m.amp - A.amp) < 1e-4) A.amp = m.amp;
      A.prog += W.speed * (m.pace ?? 1) * g.go * h;
      // the smoothed goal
      const d = add(goal.c, T.c, -1),
        q = spinOf(T.Q, goal.Q, 1);
      if (no(d) + no(q) < 1e-5) {
        T.c = goal.c.slice();
        T.Q = goal.Q.slice();
        T.V = z3();
        T.O = z3();
      } else {
        g.on = false;
        T.c = add(T.c, d, t);
        T.Q = mul(turn(q, t), T.Q);
        const v = 1 - Math.exp(-h / 0.02);
        T.V = add(T.V, add(sc(d, t / h), T.V, -1), v);
        T.O = add(T.O, add(sc(q, t / h), T.O, -1), v);
      }
    }
  };
  // Acceleration of a mouth that is away from its path: a critically damped spring brings it back. It uses the place of the
  // mouth after the time h.
  const steer = (k, h) => {
    const g = W.mouths[k],
      P = path(k),
      w = 18,
      pull = (a, d, V, v) => add(add(add(a, d, w * w), V, 2 * w), v, -2 * w);
    return {
      a: cap(pull(P.a, add(P.c, add(g.c, g.V, h), -1), P.V, g.V), 45),
      dO: cap(pull(P.dO, spinOf(mul(turn(g.O, h), g.Q), P.Q, 1), P.O, g.O), 110)
    };
  };
  // Contacts between the rims. A mouth on its way stops at the other rim, seen directly or through a door.
  const SKIN = 2.3 * RIM,
    onRing = (G, x) => {
      const p = rel(G, x),
        h = Math.hypot(p[0], p[1]) || 1e-9;
      return lab(G, [p[0] / h, p[1] / h, 0]);
    };
  // Lists the contacts between the rims. The rims separate at the speed n[0] V0 + n[1] V1 + spin, where spin comes from
  // their rotation. `out` is the speed that ends an overlap.
  const meetings = (g, h) => {
    const L = [];
    let gap = 9;
    const meet = (e, o, a, q, via) => {
      const p = via < 0 ? a : thru(g, via, a),
        d = no(add(p, q, -1));
      if (d < gap) gap = d;
      if (d >= SKIN || d < 1e-7) return;
      const u = sc(add(p, q, -1), 1 / d),
        n = [z3(), z3()];
      let spin = 0;
      const at = (k, x, u) => {
        n[k] = add(n[k], u);
        spin += dot(g[k].O, cr(add(x, g[k].c, -1), u));
      };
      if (via < 0) at(e, a, u);
      else {
        const w = mv(g[via].Q, tv(g[via ^ 1].Q, u));
        at(e, a, w);
        at(via, a, sc(w, -1));
        at(via ^ 1, p, u);
      }
      at(o, q, sc(u, -1));
      L.push({ n, spin, j: 0, out: Math.min(1.5, (0.15 * (SKIN - d)) / h) });
    };
    if (no(add(g[0].c, g[1].c, -1)) < 2.4)
      for (const y of ringPts)
        for (const e of [0, 1]) {
          const p = lab(g[e], y);
          meet(e, e ^ 1, p, onRing(g[e ^ 1], p), -1);
        }
    for (const k of [0, 1]) {
      const e = k ^ 1;
      if (no(add(g[e].c, g[k].c, -1)) > 2) continue;
      for (const y of few) {
        const p = lab(g[e], y),
          b = rel(g[k], p);
        if (dot(b, b) > 1) continue;
        const f = phase(g, W.cut, k, p),
          x = thru(g, k, p);
        for (const o of [0, 1]) {
          if (no(add(x, g[o].c, -1)) > 1.3) continue;
          const q = onRing(g[o], x);
          if (no(add(x, q, -1)) < SKIN && Math.abs(phase(g, W.cut, k ^ 1, q) - f) > PI) meet(e, o, p, q, k);
        }
      }
    }
    W.gap = gap;
    return L;
  };
  // Changes the velocities of the mouths so that their rims do not run into each other. A resting mouth stays where it is,
  // two moving ones share the change. As the contacts depend on each other, this takes several rounds.
  const contacts = h => {
    const g = W.mouths,
      L = meetings(g, h),
      busy = g.map((G, k) => G.dragged || W.driven(k) || no(G.V) > 0.02),
      yields = [0, 1].filter(k => busy[k] || !busy[k ^ 1]),
      speed = c => dot(c.n[0], g[0].V) + dot(c.n[1], g[1].V) + c.spin;
    if (!L.length) return false;
    for (const G of g) G.on = false; // mouths in contact leave their paths
    for (const c of L) {
      const v = speed(c);
      c.m = yields.reduce((s, k) => s + dot(c.n[k], c.n[k]), 0);
      c.go = Math.max(v < -0.6 ? -0.3 * v : 0, c.out);
    }
    for (let it = 0; it < 14; it++)
      for (const c of L) {
        if (c.m < 1e-9) continue;
        const j = Math.max(0, c.j + (c.go - speed(c)) / c.m);
        for (const k of yields) g[k].V = add(g[k].V, c.n[k], j - c.j);
        c.j = j;
      }
    return true;
  };
  // Two resting mouths can block each other's way. After a moment both stay where they are.
  const settleRims = (touching, h) => {
    const g = W.mouths;
    W.jam = touching && g.every((G, k) => !G.dragged && !W.driven(k)) ? W.jam + h : 0;
    if (W.jam < 0.4) return;
    W.jam = 0;
    for (const G of g) {
      for (const n in G.at) G.at[n] = G.rate[n] = 0;
      G.goal = { c: G.c.slice(), Q: G.Q.slice() };
      G.T = { c: G.c.slice(), Q: G.Q.slice(), V: z3(), O: z3() };
      for (const n of ['V', 'O', 'a', 'dO']) G[n] = z3();
    }
  };
  // Moves the mouths along their paths, or back to them, for the time T. The fingers move along, as they can reach through
  // a door.
  const moveMouths = T => {
    const n = Math.max(1, Math.ceil(T / DT)),
      h = T / n,
      ke = 1 - Math.exp(-h / 0.012);
    for (let i = 0; i < n; i++) {
      aimHands(h);
      clocks(h);
      W.mouths.forEach((g, k) => {
        if (g.on) return drive(k);
        const s = steer(k, h);
        g.a = add(g.a, add(s.a, g.a, -1), ke);
        g.dO = add(g.dO, add(s.dO, g.dO, -1), ke);
        g.V = cap(add(g.V, g.a, h), 9);
        g.O = cap(add(g.O, g.dO, h), 14);
      });
      settleRims(contacts(h), h);
      W.mouths.forEach((g, k) => {
        if (g.on) return;
        g.c = add(g.c, g.V, h);
        g.Q = mul(turn(g.O, h), g.Q);
        // back on the path
        const P = path(k);
        if (
          no(g.T.V) + no(g.T.O) < 1e-6 &&
          W.gap > SKIN &&
          no(add(P.c, g.c, -1)) + no(spinOf(g.Q, P.Q, 1)) < 1.5e-3 &&
          no(add(P.V, g.V, -1)) + no(add(P.O, g.O, -1)) < 0.03
        ) {
          g.on = true;
          drive(k);
        }
      });
    }
    for (const g of W.mouths) {
      g.Q = square(g.Q);
      g.T.Q = square(g.T.Q);
    }
  };
  // Takes mouth k to its goal at once, without passing through the space between. A body that is partly through a door
  // is put together on one side first.
  W.jump = k => {
    flatten();
    for (const l of W.links) {
      if (!l.w.length) continue;
      for (const [q, w] of reach(l.a)) {
        if (w.length) q.v = l.a.v.slice();
        q.x = seen(W.mouths, w, q.x);
      }
      for (const m of W.links) if (m.a.part === l.a.part) m.w = [];
    }
    const g = W.mouths[k];
    g.T = { c: g.goal.c.slice(), Q: g.goal.Q.slice(), V: z3(), O: z3() };
    const p = pose(k, 0);
    Object.assign(g, { c: p.c, Q: p.Q.slice(), V: z3(), O: z3(), a: z3(), dO: z3(), on: true });
    setDoor();
    W.wake();
  };
  // The field at the points X: g, the acceleration of a ball at rest, A, minus the velocity of space, and w, its rotation.
  const PTS = core.f64(core.ex.points(), 9 * 4096);
  // The points belong to the doors at the angle `cut`, and a ball at rest is at rest in these coordinates.
  W.fieldsAt = (X, cut = W.cut) => {
    if (!W.calm)
      return X.map(x => {
        // gravity as in the games is the same everywhere in the room
        let g = W.G,
          y = x,
          u = z3();
        const w = cut == W.fieldCut ? [] : W.out(x);
        for (const k of w) y = thru(W.mouths, k, y);
        for (const k of back(w)) {
          [y, u] = thruV(W.mouths, k, y, u);
          g = W.passDir(k, g);
        }
        return { g, A: sc(u, -1), w: z3() };
      });
    X.forEach((x, i) => PTS.set(x, 9 * i));
    core.ex.field_at(X.length, cut);
    const at = i => Array.from(PTS.subarray(i, i + 3));
    return X.map((_, i) => ({ g: at(9 * i), A: at(9 * i + 3), w: at(9 * i + 6) }));
  };
  W.pull = x => W.fieldsAt([x], W.fieldCut)[0].g; // at the place x of the room
  // Balls.
  // The flight of a ball over the time h in the present field, for aiming. The angles around the rims are followed by `doors`.
  const flight = (x, v, h) => {
    const acc = (x, v) => {
        const q = W.fieldsAt([x], W.fieldCut)[0];
        return add(q.g, cr(v, q.w), 2);
      },
      u = add(v, acc(add(x, v, h / 2), v), h);
    return { x: add(add(x, v, h / 2), u, h / 2), v: u };
  };
  // A wheel with paddles on a fixed axle. Gravity and the fields act on the paddles.
  W.addWheel = (c, axis, n, R, o = {}) => {
    const u = sc(axis, 1 / no(axis)),
      e = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let p = cr(u, e);
    p = sc(p, 1 / no(p));
    const H = { c, u, p, q: cr(u, p), n, R, th: o.th || 0, w: o.w || 0, m: o.m || 0.5, r: 0.05, id: ++ids };
    W.wheels.push(H);
    return H;
  };
  W.paddles = H => {
    return Array.from({ length: H.n }, (_, i) => {
      const a = H.th + (i * 2 * PI) / H.n;
      return add(sc(H.p, Math.cos(a)), H.q, Math.sin(a));
    });
  };
  const turnWheel = (H, T) => {
    let tq = 0,
      In = 0;
    for (const e of W.paddles(H))
      for (const s of [0.5, 1]) {
        const r = sc(e, s * H.R),
          x = add(H.c, r),
          m = H.m / 2;
        tq += m * dot(H.u, cr(r, W.pull(x)));
        In += m * dot(r, r);
      }
    H.I = In;
    H.w = (H.w + (T * tq) / In) * Math.exp(-0.3 * T);
    H.th += T * H.w;
    for (const e of W.paddles(H))
      for (const b of W.balls) {
        if (b.gone) continue;
        let [x, v] = W.room(b);
        const y = add(x, H.c, -1),
          s = Math.max(0, Math.min(H.R, dot(y, e))),
          p = add(H.c, e, s),
          n = add(x, p, -1),
          d = no(n);
        if (d > b.r + H.r || d < 1e-9) continue;
        const u = sc(n, 1 / d),
          arm = dot(H.u, cr(add(p, H.c, -1), u)),
          vr = dot(v, u) - H.w * arm;
        x = add(x, u, b.r + H.r - d);
        if (vr < 0) {
          const j = (-1.3 * vr) / (1 / b.w + (arm * arm) / H.I);
          v = add(v, u, j / b.w);
          H.w -= (j * arm) / H.I;
        }
        nudge(b, x, v);
        b.rest = 0;
      }
  };
  // Hands the state to the core, lets it take one step and takes the result back. The mouths move from A to their present
  // places in the time T.
  const BEADS = 420,
    LINKS = 2600,
    PAR = core.f64(core.ex.params(), 96),
    BE = core.f64(core.ex.beads(), 16 * BEADS),
    LI = core.f64(core.ex.links(), 12 * LINKS),
    EV = core.i32(core.ex.events(), 4000),
    HITS = core.f64(core.ex.sounds(), 512);
  const advance = (T, A) => {
    const B = W.balls.slice(-BEADS),
      at = new Map(B.map((b, i) => [b, i])),
      L = W.links.filter(l => at.has(l.a) && at.has(l.b)).slice(-LINKS);
    W.near = W.gap < (W.near ? 0.75 : 0.65);
    const table = core.door(fields[+(W.near || W.fine || !!W.bend)], W.cut); // the fields of both sides are joined on the present doors
    PAR.set([T, B.length, L.length, table, W.cut, +!W.calm, ...W.G, ...ROOM, RIM, W.wall, W.rub, W.bounce]);
    PAR[90] = W.fieldCut;
    W.mouths.forEach((g, k) =>
      PAR.set(
        [A[k], g].flatMap(q => [...q.c, ...q.Q, ...q.V, ...q.O]),
        16 + 36 * k
      )
    );
    const kinds = new Map();
    B.forEach((b, i) => {
      if (b.part && !kinds.has(b.part)) kinds.set(b.part, kinds.size + 1);
      const m = b.w * (b.gone ? 1e-5 : 1),
        o = 16 * i;
      const stands = b.pin && b.foot;
      BE.set(stands ? b.top : b.x, o);
      BE.set(b.v, o + 3);
      BE[o + 6] = m;
      BE[o + 7] = b.r;
      BE[o + 8] = b.pin ? 1 : b.gone ? 2 : 0;
      BE[o + 9] = +b.in;
      BE[o + 10] = b.wire && W.wires ? W.wires.d : -1;
      BE[o + 11] = b.part ? kinds.get(b.part) : 0;
      BE[o + 12] = stands ? 1 : 0;
      let f = b.pull || z3();
      if (W.air) {
        // the air is at rest in the room
        let u = sc(W.room(b)[1], -W.air);
        for (const k of back(W.out(b.x))) u = W.passDir(k, u);
        f = add(f, u);
      }
      BE.set(stands ? b.foot : sc(f, m), o + 13);
      b.pull = null;
    });
    L.forEach((l, i) => {
      const o = 12 * i,
        w = l.w.slice(0, 5);
      LI.set([at.get(l.a), at.get(l.b), l.len, l.r, +!!l.slack, +!!l.show, w.length], o);
      LI.set(w, o + 7);
    });
    core.ex.step();
    if (!T) return;
    for (let i = 0; i < PAR[88]; i++) passed(B[EV[2 * i]], EV[2 * i + 1]);
    if (W.onhit) for (let i = 0; i < PAR[89]; i++) if (HITS[2 * i] > 0.3) W.onhit(HITS[2 * i], HITS[2 * i + 1]);
    B.forEach((b, i) => {
      const o = 16 * i;
      b.x = Array.from(BE.subarray(o, o + 3));
      b.v = Array.from(BE.subarray(o + 3, o + 6));
      b.in = !!BE[o + 9];
    });
    L.forEach((l, i) => (l.w = Array.from(LI.subarray(12 * i + 7, 12 * i + 7 + LI[12 * i + 6]))));
  };
  // Time step.
  // A portal can change its speed within a few frames. The step is then split, so that the pull on the balls and the
  // speed at the door fit together.
  // How many parts a step needs: two while a mouth is accelerating.
  W.parts = T => {
    let most = 0;
    for (let k = 0; k < 2; k++)
      if (W.driven(k) && W.mouths[k].on) {
        const [a, b, c, d] = [-1, 0, 1, 2].map(i => pose(k, i * T).c);
        for (let i = 0; i < 3; i++)
          most = Math.max(most, Math.abs(c[i] - 2 * b[i] + a[i]) / T, Math.abs(d[i] - 2 * c[i] + b[i]) / T);
      }
    return most > 0.06 ? 2 : 1;
  };
  W.step = (T, n = W.parts(T)) => {
    W.lastStep = T;
    for (const b of W.balls) {
      b.x0 = b.x;
      b.w0 = [];
    }
    for (let i = 0; i < n; i++) stepOnce(T / n);
  };
  const stepOnce = T => {
    emit();
    const M = W.mouths.map(g => ({ ...g }));
    for (let k = 0; k < 2; k++) if (W.driven(k) && W.mouths[k].on) drive(k);
    // after a sudden change of a speed the beads keep their velocities in the room
    if (W.mouths.some((g, k) => no(add(g.V, M[k].V, -1)) + no(add(g.O, M[k].O, -1)) > 1e-12)) flatten(M);
    setDoor();
    const A = W.mouths.map(g => ({ ...g })),
      B = W.mouths;
    W.t += T;
    pullBalls(T);
    moveMouths(T);
    advance(T, A);
    const moving = B.some((g, k) => {
      const shift = no(add(g.c, A[k].c, -1)) + no(spinOf(A[k].Q, g.Q, 1));
      return shift > 1e-9 || no(g.V) + no(g.a) > 1e-9;
    });
    W.still = !moving && !W.wasMoving;
    W.wasMoving = moving;
    onWires();
    for (const H of W.wheels) turnWheel(H, T);
    for (const b of W.balls) {
      const [x, v] = W.room(b);
      // the rods of a body can press its beads into a wall
      if (b.in && b.part && x.some((q, d) => Math.abs(q) > ROOM[d]))
        nudge(
          b,
          x.map((q, d) => Math.max(-ROOM[d], Math.min(ROOM[d], q))),
          v.map((q, d) => (Math.abs(x[d]) > ROOM[d] && q * x[d] > 0 ? 0 : q))
        );
      b.rest = no(add(x, b.at || z3(), -1)) < 2e-4 ? b.rest + 1 : 0;
      b.at = x;
      // the doors passed in room coordinates
      const o = W.out(b.x);
      b.laps = (b.laps || 0) + tidy([...back(b.o || []), ...(b.new || []), ...o]).length;
      b.o = o;
      b.new = [];
    }
    for (const [i, b] of W.balls.entries()) {
      b.size += ((b.gone ? 0 : 1) - b.size) * (1 - Math.exp(-T * 14));
      if (!b.foot && (!b.part || b.lead)) leave(b, i, moving, A, B, T);
    }
    if (moving || W.hands.size) cutBodies();
    turnNo++;
    for (const b of W.balls)
      if (!b.x.every(Number.isFinite) || !b.v.every(Number.isFinite)) {
        // never let one broken body spread to the others
        console.warn('broken body', b.kind, b.id);
        for (const q of W.body(b)) {
          q.gone = true;
          q.size = 0;
          q.x = z3();
          q.v = z3();
        }
      }
    if (W.balls.some(b => b.gone && b.size < 0.03)) {
      W.balls = W.balls.filter(b => !(b.gone && b.size < 0.03));
      W.links = W.links.filter(l => W.balls.includes(l.a) && W.balls.includes(l.b));
    }
  };
  // Computes the initial velocity for a throw from x to the point q of mouth k, or to the fixed point q for k < 0.
  // It simulates the flight, corrects the velocity by the miss distance and repeats.
  W.aim = (x, q, k, speed) => {
    const ahead = (m, t) => ({ ...W.mouths[m], ...pose(m, t) }),
      at = t => (k < 0 ? q : lab(ahead(k, t), q));
    // Time of flight for the given speed at the start: |d/t - G t/2| = speed. If the speed is too low to get there, the
    // throw goes as far as possible in this direction and falls short.
    let short = false;
    const time = d => {
      const g2 = dot(W.G, W.G) / 4,
        b = speed * speed + dot(d, W.G),
        c = dot(d, d),
        D = b * b - 4 * g2 * c;
      short = b < 0 || D < 0;
      return Math.sqrt(short ? Math.sqrt(c / g2) : (2 * c) / (b + Math.sqrt(D)));
    };
    let tau = time(add(at(0), x, -1));
    tau = time(add(at(Math.min(tau, 3)), x, -1));
    // for a rotating mouth, choose an arrival time with the mouth facing the throw
    if (k >= 0 && no(W.mouths[k].O) > 0.6) {
      let best = -9,
        b = tau;
      for (let t = 0.7 * tau; t < 1.9 * tau; t += 0.03) {
        const M = ahead(k, t).Q,
          d = add(at(t), x, -1),
          s = Math.min(0.8, Math.abs(M[2] * d[0] + M[5] * d[1] + M[8] * d[2]) / no(d)) - 0.25 * Math.abs(t / tau - 1);
        if (s > best) {
          best = s;
          b = t;
        }
      }
      tau = b;
    }
    let v = add(sc(add(at(tau), x, -1), 1 / tau), W.G, -tau / 2);
    if (short) return sc(v, speed / no(v));
    for (let i = 0; i < 4; i++) {
      let y = x,
        u = v;
      const n = 14,
        h = tau / n;
      for (let j = 0; j < n; j++) {
        const r = flight(y, u, h);
        y = r.x;
        u = r.v;
      }
      const e = add(at(tau), y, -1);
      if (!e.every(Number.isFinite)) break;
      v = add(v, cap(e, 1.5), 1 / tau);
      if (no(e) < 0.01) break;
    }
    return v;
  };
  // Fingers.
  // Starts dragging a ball, or a body by its bead b. x is the touched point on the straight line of the finger, w lists
  // the doors crossed by this line.
  W.hold = (id, b, x, w = []) => {
    const T = along(W.mouths, w, x),
      raw = seen(W.mouths, w, T);
    W.hands.set(id, { b, w: w.slice(), T, Tv: z3(), raw, off: add(raw, x, -1) });
    b.rest = 0;
  };
  W.moveHand = (id, x) => {
    const h = W.hands.get(id);
    if (h) h.raw = add(x, h.off);
  };
  W.letGo = id => W.hands.delete(id);
  // The places of the fingers after smoothing, behind the doors that they reach through.
  const aimHands = h => {
    for (const H of W.hands.values()) {
      const e = 1 - Math.exp(-h / 0.022),
        want = along(W.mouths, H.w, H.raw),
        T1 = add(H.T, add(want, H.T, -1), e);
      H.Tv = add(H.Tv, add(sc(add(T1, H.T, -1), 1 / h), H.Tv, -1), 1 - Math.exp(-h / 0.02));
      H.T = T1;
    }
  };
  // Whether a rigid body is partly through a door. It is pulled gently then, so that the rim can hold it.
  W.halfway = b => !!b.part && W.links.some(l => l.a.part === b.part && between(l).length);
  // A dragged ball follows its finger like a critically damped spring. A rigid body is pulled as a whole.
  const pullBalls = T => {
    for (const h of W.hands.values()) {
      const b = h.b;
      if (!b) continue;
      if (b.gone || !W.balls.includes(b)) continue;
      // behind a door the finger can point outside the room
      const o = W.out(b.x),
        to = b.in
          ? along(
              W.mouths,
              back(o),
              along(W.mouths, o, h.T).map((v, d) => Math.max(-ROOM[d], Math.min(ROOM[d], v)))
            )
          : h.T,
        w = 20,
        a = cap(add(sc(add(to, b.x, -1), w * w), add(h.Tv, b.v, -1), 2 * w), !b.soft && W.halfway(b) ? 120 : 400),
        L = b.part && !b.soft ? W.body(b) : [b];
      for (const q of L) {
        if (q.pin) continue;
        q.pull = a;
        q.rest = 0;
      }
      if (b.pin) {
        const d = cap(add(along(W.mouths, o, to), along(W.mouths, o, b.x), -1), 6 * T);
        W.rearrange(b, (x, v) => [add(x, d), v], b.soft);
      }
    }
  };
  // Bodies. A body is a single ball or several beads joined by links, all with the same `part`.
  W.body = b => (b.part ? W.balls.filter(q => q.part === b.part && !q.gone) : [b]);
  // The doors on the way from the bead b along the links to every bead of its body
  const reach = b => {
    const ways = new Map([[b, []]]);
    if (b.part)
      for (const [a, w] of ways)
        for (const l of W.links) {
          if (l.a === a && !ways.has(l.b)) ways.set(l.b, tidy([...w, ...l.w]));
          if (l.b === a && !ways.has(l.a)) ways.set(l.a, tidy([...w, ...back(l.w)]));
        }
    return ways;
  };
  // The ways that lead from the beads of a body to the room coordinates of its bead b. Seen from there, the body is in one piece.
  const whole = b => {
    const ways = reach(b),
      o = W.out(b.x);
    return W.body(b).map(q => [q, tidy([...back(ways.get(q) || []), ...o])]);
  };
  // The centre of a body in the room coordinates of its bead b
  W.centre = b => {
    let c = z3(),
      m = 0;
    for (const [q, w] of whole(b)) {
      c = add(c, along(W.mouths, w, q.x), q.w);
      m += q.w;
    }
    return m ? sc(c, 1 / m) : W.room(b)[0];
  };
  // Changes the places and velocities of the beads of a body, or only of its bead b. `f` gets both in the room coordinates of
  // the bead b and returns the new ones.
  W.rearrange = (b, f, alone) => {
    for (const [q, w] of alone ? [[b, W.out(b.x)]] : whole(b)) {
      const y = q.x;
      [q.x, q.v] = alongV(back(w), ...f(...alongV(w, y, q.v), q));
      step1(q, y, W.mouths, W.mouths);
    }
  };
  // Solid bodies. The corners in b.local span a convex solid. `hull` finds its faces, as rings of corners, and its edges.
  const hull = P => {
    const n = P.length,
      c = sc(P.reduce((s, p) => add(s, p), z3()), 1 / n),
      faces = new Map(),
      edges = new Set();
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        for (let k = j + 1; k < n; k++) {
          let u = cr(add(P[j], P[i], -1), add(P[k], P[i], -1));
          if (no(u) < 1e-7) continue;
          u = sc(u, 1 / no(u));
          if (dot(u, add(P[i], c, -1)) < 0) u = sc(u, -1);
          const h = P.map(p => dot(u, add(p, P[i], -1)));
          if (h.some(v => v > 1e-5)) continue;
          const on = h.map((v, q) => q).filter(q => h[q] > -1e-5),
            m = sc(on.reduce((s, q) => add(s, P[q]), z3()), 1 / on.length),
            e = add(P[on[0]], m, -1),
            f = cr(u, e),
            turnOf = q => Math.atan2(dot(add(P[q], m, -1), f), dot(add(P[q], m, -1), e));
          if (!faces.has(on.join())) faces.set(on.join(), { u, on: on.sort((a, b) => turnOf(a) - turnOf(b)) });
        }
    for (const { on } of faces.values()) on.forEach((a, i) => edges.add([a, on[(i + 1) % on.length]].sort((x, y) => x - y).join()));
    return { c, faces: [...faces.values()], edges: [...edges].map(e => e.split(',').map(Number)) };
  };
  const volume = (P, { c, faces }) => {
    let v = 0;
    for (const { on } of faces)
      for (let i = 1; i < on.length - 1; i++)
        v += Math.abs(dot(add(P[on[0]], c, -1), cr(add(P[on[i]], c, -1), add(P[on[i + 1]], c, -1)))) / 6;
    return v;
  };
  // The linear map from the places Y to the places X that fits best, as a function
  const fitted = (Y, X) => {
    const mean = L => sc(L.reduce((s, p) => add(s, p), z3()), 1 / L.length),
      y = mean(Y),
      x = mean(X),
      S = Array(9).fill(0),
      R = Array(9).fill(0);
    Y.forEach((p, i) => {
      const a = add(p, y, -1),
        b = add(X[i], x, -1);
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          S[3 * r + c] += a[r] * a[c];
          R[3 * r + c] += b[r] * a[c];
        }
    });
    const rows = [S.slice(0, 3), S.slice(3, 6), S.slice(6, 9)],
      d = dot(rows[0], cr(rows[1], rows[2])),
      V = [cr(rows[1], rows[2]), cr(rows[2], rows[0]), cr(rows[0], rows[1])], // the inverse, S being symmetric
      M = mul(R, V.flat().map(v => v / d));
    return { M, at: p => add(x, mv(M, add(p, y, -1))) };
  };
  const solids = new WeakMap();
  // Usually a rim pushes a solid body away. If the body cannot give way, the rim cuts it in two like a wire. The cut contains the wire
  // and the way that it has gone since it touched the body.
  const cutBodies = () => {
    const done = new Set();
    for (const b of W.balls.slice()) {
      if (!b.local || b.gone || done.has(b.part)) continue;
      done.add(b.part);
      const far = 2.2 * Math.max(...W.body(b).map(q => no(q.local)));
      W.mouths.forEach((g, k) => {
        const p = rel(g, b.x),
          touched = (b.touched ||= [null, null]);
        if (b.gone || Math.hypot(Math.hypot(p[0], p[1]) - 1, p[2]) > far) return void (touched[k] = null);
        let best = null;
        const L = whole(b),
          Y = L.map(([q]) => q.local);
        if (L.length < 4) return;
        if (!solids.has(b)) solids.set(b, hull(Y));
        const H = solids.get(b),
          at = L.map(([q, w]) => alongV(w, q.x, q.v)),
          F = fitted(Y, at.map(q => q[0]));
        for (let i = 0; i < 96; i++) {
          const a = (i * PI) / 48,
            x = lab(g, [Math.cos(a), Math.sin(a), 0]),
            y = tv(F.M, add(x, F.at(z3()), -1)),
            deep = Math.min(...H.faces.map(f => dot(f.u, add(Y[f.on[0]], y, -1))));
          // among points that are nearly as deep, the one nearest to the middle counts
          const rank = deep - 0.15 * no(add(y, H.c, -1));
          if (deep > -RIM - b.r - 0.03 && rank > (best?.rank ?? -9) + 1e-6) best = { rank, deep, y, a, g, L, Y, H, F, at };
        }
        if (!best) touched[k] = null;
        else if (!touched[k]) touched[k] = { y: best.y, v: best.at.map(q => tv(best.F.M, q[1])) };
        else if (best.deep > (stuck(best, touched[k].y) ? 0.02 : 0.07) - RIM - b.r && split(b, { ...best, from: touched[k] })) b.gone = true;
      });
    }
  };
  // Whether something fixed is in the way of a body that the rim pushes along the way from y0 to y
  const stuck = ({ y, F, at }, y0) => {
    const u = mv(F.M, add(y, y0, -1)),
      l = no(u);
    if (l < 0.02) return false;
    return at.some(([x]) => {
      const e = add(x, u, 0.08 / l);
      return (
        e.some((v, d) => Math.abs(v) > ROOM[d] - 0.065 && v * u[d] > 0.5 * l * Math.abs(v)) ||
        W.balls.some(q => q.pin && !q.part && no(add(e, W.room(q)[0], -1)) < q.r + 0.065)
      );
    });
  };
  const split = (b, { y, a, g, from: first, L, Y, H, F }) => {
    const t = tv(F.M, mv(g.Q, [-Math.sin(a), Math.cos(a), 0]));
    let N = cr(t, add(y, first.y, -1));
    if (no(N) < 0.02) return false;
    N = sc(N, 1 / no(N));
    const gap = RIM + b.r,
      made = [];
    for (const way of [1, -1]) {
      const s = Y.map(p => way * dot(N, add(p, y, -1)) - gap);
      if (Math.max(...s) < 0.03) return false;
      const P = Y.filter((p, i) => s[i] >= 0);
      for (const [i, j] of H.edges) if (s[i] >= 0 != s[j] >= 0) P.push(add(Y[i], add(Y[j], Y[i], -1), s[i] / (s[i] - s[j])));
      // corners that nearly coincide become one
      const Q = P.filter((p, i) => P.every((q, j) => j >= i || no(add(p, q, -1)) > 0.01));
      if (Q.length < 4) return false;
      const K = hull(Q);
      if (K.faces.length < 4) return false;
      made.push({ Q, K, size: volume(Q, K), from: L[s.indexOf(Math.max(...s))] });
    }
    const all = made[0].size + made[1].size,
      mass = L.reduce((m, [q]) => m + q.w, 0),
      old = new Set(L.map(([q]) => q));
    if (Math.min(made[0].size, made[1].size) < 0.1 * all) return false;
    // The wire goes through without a push, so both halves keep the velocity that the body had when the wire touched it.
    const V = fitted(Y, first.v);
    for (const { Q, K, size, from: [from, w] } of made) {
      // the half as seen from one of its old corners
      const way = tidy([...back(w), ...W.out(from.x)]),
        start = W.room(from)[0],
        L = Q.map(p => alongV(way, F.at(p), mv(F.M, V.at(p)))),
        part = 'p' + ++parts + '-' + ids,
        { kind, scale, hue, r, tail, from: source, thrown } = b;
      const B = Q.map((p, i) =>
        W.ball(...L[i], hue, {
          part,
          kind,
          scale,
          r,
          tail,
          thrown,
          ...(source && { from: source }),
          local: add(p, K.c, -1),
          w: ((mass * size) / all) / Q.length,
          size: 1,
          lead: true,
          cut: true
        })
      );
      const seenEdges = new Set(K.edges.map(e => e.join()));
      for (let i = 0; i < B.length; i++)
        for (let j = i + 1; j < B.length; j++)
          W.link(B[i], B[j], no(add(Q[i], Q[j], -1)), { show: seenEdges.has(i + ',' + j), r: r * 0.62, slack: false });
      for (const q of B) step1(q, start, W.mouths, W.mouths, W.fieldCut, W.cut);
    }
    for (const [id, h] of W.hands) if (old.has(h.b)) W.hands.delete(id);
    W.balls = W.balls.filter(q => !old.has(q));
    W.links = W.links.filter(l => !old.has(l.a) && !old.has(l.b));
    if (W.onhit) W.onhit(4, 0.2);
    return true;
  };
  W.remove = b => {
    for (const q of W.body(b)) q.gone = true;
  };
  const frame = (pts, edges, o) => ({ pts, edges, ...o });
  // Shapes: points of the beads in units of the size, edges with visible rods, and braces between all other pairs.
  const SHAPES = {
    cube: () =>
      frame(
        [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]),
        (i, j) => [1, 2, 4].includes(i ^ j)
      ),
    domino: () =>
      frame(
        [
          [-0.7, 0, -1.4],
          [0.7, 0, -1.4],
          [-0.7, 0, 1.4],
          [0.7, 0, 1.4],
          [-0.7, 0.45, -1.4],
          [0.7, 0.45, -1.4],
          [-0.7, 0.45, 1.4],
          [0.7, 0.45, 1.4]
        ],
        (i, j) => [1, 2, 4].includes(i ^ j)
      ),
    person: () =>
      frame(
        // head, neck, hips, elbows and hands, knees and feet
        [
          [0, 0, 2.1],
          [0, 0, 1.4],
          [0, 0, 0],
          [-0.8, 0, 0.9],
          [-1.4, 0, 0.3],
          [0.8, 0, 0.9],
          [1.4, 0, 0.3],
          [-0.45, 0, -1],
          [-0.55, 0, -2],
          [0.45, 0, -1],
          [0.55, 0, -2]
        ],
        (i, j) => ['0,1', '1,2', '1,3', '3,4', '1,5', '5,6', '2,7', '7,8', '2,9', '9,10'].includes(i + ',' + j),
        { brace: (i, j) => ['0,2', '3,5', '7,9'].includes(i + ',' + j), head: 0.42 }
      )
  };
  let parts = 0;
  // Adds a body at x with velocity v and returns its first bead. Options: size, hue, w (mass), Q (rotation).
  // Mass of a whole body of each kind in units of a ball. It is spread evenly over its beads.
  const MASS = { rope: 1.2, chain: 6, cube: 2, domino: 1.6, person: 2 };
  W.spawn = (kind, x, v, o) => {
    const b = make(kind, x, v, o);
    // x and v are given in room coordinates
    if (b.x) W.settle(W.body(b));
    return b;
  };
  // Brings new beads from room coordinates to the present ones.
  W.settle = L => {
    for (const q of L) step1(q, q.x, W.mouths, W.mouths, W.fieldCut, W.cut);
  };
  const make = (kind, x, v = z3(), o = {}) => {
    const z = o.size ?? 1,
      hue = o.hue ?? 0,
      w = o.w ?? 1,
      Q = o.Q || I,
      note = {
        kind,
        scale: z,
        ...(o.wait && { pin: true, until: W.t + o.wait }),
        ...(o.tail && { tail: o.tail }),
        ...(o.from && { from: o.from }),
        ...(o.thrown && { thrown: true })
      };
    const fit = x.map((c, d) => (o.free ? c : Math.max(-ROOM[d] + 0.15, Math.min(ROOM[d] - 0.15, c))));
    if (kind == 'wheel') return W.addWheel(fit, mv(Q, [0, 1, 0]), 6, 0.76 * z);
    if (kind == 'ball') return W.ball(fit, v, hue, { r: BALL * z, w, ...note });
    const part = 'p' + ++parts + '-' + ids;
    if (kind == 'rope' || kind == 'chain') {
      const n = Math.round(12 * z),
        d = 0.17,
        down = no(W.G) ? sc(W.G, 1 / no(W.G)) : [0, 0, -1],
        B = [];
      for (let i = 0; i < n; i++) {
        const last = kind == 'chain' && i == n - 1;
        B.push(
          W.ball(add(fit, down, d * i - (kind == 'rope' ? (d * (n - 1)) / 2 : 0)), v, last ? 0 : hue, {
            part,
            soft: true,
            r: last ? 0.17 : 0.055,
            w: last ? 5 : (w * MASS.rope) / n,
            lead: last,
            pin: kind == 'chain' && !i,
            ...note
          })
        );
        if (i) W.link(B[i - 1], B[i], d, { r: 0.03, hue });
      }
      return B[0];
    }
    const { pts, edges, brace, head } = SHAPES[kind](),
      h = 0.24 * z,
      r = 0.065 * Math.min(1.6, Math.max(0.6, z));
    const B = pts.map((p, i) =>
      W.ball(add(fit, mv(Q, sc(p, h))), v, hue, {
        part,
        ...(!brace && { local: sc(p, h) }), // its place in a solid body
        r: head && !i ? head * h : r,
        w: (w * MASS[kind]) / pts.length,
        ...note,
        soft: !!brace,
        lead: !i || !head,
        tail: 0.6
      })
    );
    for (let i = 0; i < B.length; i++)
      for (let j = i + 1; j < B.length; j++) {
        const show = edges(i, j);
        if (show || !brace || brace(i, j))
          W.link(B[i], B[j], no(add(B[i].x, B[j].x, -1)), { show, r: r * 0.62, slack: false });
      }
    return B[0];
  };
  const HUES = 4;
  // Adds the rotation rate o to a body, or turns it by the vector o at once.
  W.whirl = (b, o, now) => {
    const c = W.centre(b);
    W.rearrange(b, (x, v) => (now ? [add(c, mv(turn(o, 1), add(x, c, -1))), v] : [x, add(v, cr(o, add(x, c, -1)))]));
    W.wake();
  };
  W.wake = () => {
    for (const b of W.balls) {
      b.rest = 0;
      // after the room became smaller
      if (!b.in) continue;
      const [x, v] = W.room(b);
      nudge(b, x.map((q, d) => Math.max(b.r - ROOM[d], Math.min(ROOM[d] - b.r, q))), v);
    }
  };
  // Size of a body, as a multiple of the usual size of its kind.
  W.sizeOf = b => b.scale || b.r / BALL;
  // Changes the radius and the mass of a body.
  W.resize = (b, f) => {
    const c = W.centre(b);
    if (!b.soft) W.rearrange(b, (x, v) => [add(c, add(x, c, -1), f), v]);
    for (const q of W.body(b)) {
      q.scale = W.sizeOf(q) * f;
      q.r *= f;
    }
    for (const l of W.links)
      if (b.part && l.a.part === b.part) {
        l.r *= f;
        if (!b.soft) l.len *= f;
      }
  };
  W.weigh = (b, w) => {
    for (const q of W.body(b)) q.w = w;
  };
  // Emitters add bodies at regular times. With `clear` the earlier ones disappear, with `rest` a new one comes when the
  // last has come to rest. `sync` counts the phase of the portals.
  const FULL = 230, // most beads in the room before the oldest poured ones go
    THROWN = 60; // most thrown bodies
  const unitOf = v => sc(v, 1 / no(v));
  const emit = () => {
    for (const b of W.balls)
      if (b.until && W.t >= b.until) {
        b.until = 0;
        b.pin = false;
      }
    for (const E of W.emitters) {
      if (E.on === false) continue;
      // with `sync` things appear at a fixed point of the portal's motion, whatever its speed
      const lead = E.sync && W.mouths.find(g => g.motion.prog),
        pace = lead ? (lead.motion.pace ?? 1) * W.speed : 1,
        t = (lead ? lead.at.prog : E.sync ? W.phase : W.t) + (E.off || 0),
        n = Math.floor(t / E.every),
        mine = W.balls.filter(b => b.from === E.id && !b.gone);
      if (E.n == null) E.n = E.start ? n - 1 : n;
      if (E.rest ? mine.length && mine.every(b => b.rest <= 70) : n == E.n) continue;
      E.n = n;
      E.count = (E.count || 0) + 1;
      if (E.clear || E.rest) for (const b of mine) b.gone = true;
      if (E.shape) W.bend = E.shape[E.count % E.shape.length]; // shape of the opening, in turns
      let L = E.cycle ? [E.list[E.count % E.list.length]] : E.list;
      if (E.nozzle) {
        const a = 2.4 * E.count,
          r = E.spread * Math.sqrt((0.618 * E.count) % 1),
          e = unitOf(cr(E.dir, Math.abs(E.dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])),
          d = add(add(E.dir, e, r * Math.cos(a)), cr(E.dir, e), r * Math.sin(a));
        L = [
          {
            x: add(E.at, E.dir, 0.2 + 0.13 * E.size),
            v: sc(d, E.speed),
            kind: E.kind,
            size: E.size,
            free: true,
            tail: 0.4
          }
        ];
      }
      for (const q of L) {
        let { x, v = z3() } = q;
        if (E.turning) {
          const g = W.mouths[0],
            Q = turn([0, 0, 1], g.at.orbit);
          x = mv(Q, x);
          v = add(mv(Q, v), cr([0, 0, g.rate.orbit * W.speed], x));
        }
        const { x: _, v: __, kind = 'ball', ...o } = q;
        if (E.fan) v = mv(turn([0, 0, 1], 2.4 * E.count), v);
        W.spawn(kind, x, v, { hue: E.count % HUES, ...o, ...(o.wait && { wait: o.wait / pace }), from: E.id });
      }
      const seenParts = [...new Set(W.balls.filter(b => b.from === E.id && !b.gone).map(b => b.part || b))];
      for (const p of seenParts.slice(0, Math.max(0, seenParts.length - (E.keep || 12) * L.length)))
        for (const b of W.balls) if (b === p || b.part === p) b.gone = true;
    }
    // removes the oldest thrown bodies above the limit, and the oldest thrown or poured ones in a full room
    const drop = (L, n) => {
      const parts = [...new Set(L.map(b => b.part || b))].slice(0, Math.max(0, n));
      for (const p of parts) for (const b of W.balls) if (b === p || b.part === p) b.gone = true;
    };
    const thrown = W.balls.filter(b => b.thrown && !b.gone);
    drop(thrown, new Set(thrown.map(b => b.part || b)).size - THROWN);
    const poured = W.balls.filter(b => !b.foot).length;
    if (poured > FULL)
      drop(
        W.balls.filter(b => (b.thrown || b.from) && !b.gone),
        Math.ceil((poured - FULL) / 8)
      );
  };
  // Beads on wires stay on the nearest wire. This is done right after the step, so that a bead coming out of a door is on its wire at
  // once.
  const onWires = () => {
    if (W.wires)
      for (const b of W.balls) {
        if (!b.wire) continue;
        const [x, v] = W.room(b);
        let q = null,
          m = 9;
        for (const a of W.wires.at) {
          const e = [0, 1, 2].map(i => (i == W.wires.d ? 0 : a[i] - x[i]));
          if (no(e) < m) {
            m = no(e);
            q = e;
          }
        }
        nudge(
          b,
          add(x, q),
          v.map((v, i) => (i == W.wires.d ? v : 0))
        );
      }
  };
  W.addEmitter = E => {
    W.emitters.push({ id: 'e' + ++ids, ...E });
    return W.emitters.at(-1);
  };
  W.unstring = () => {
    W.wires = null;
    W.bars = [];
    for (const b of W.balls) b.wire = false;
  };
  // Starts all motions at full rate. Called after the setup of a scene.
  W.begin = () => {
    for (const g of W.mouths) {
      for (const n in g.rate) g.rate[n] = g.motion[n];
      g.at.amp = g.motion.amp;
    }
    for (const b of W.balls) b.size = 1;
    W.refresh();
  };
  // Prepares the fields for the present positions without moving anything.
  W.refresh = () => {
    for (let k = 0; k < 2; k++) if (W.mouths[k].on) drive(k);
    setDoor();
    advance(0, W.mouths);
  };
  // Moves the mouths to their goals while time stands still. Stops at the other rim.
  W.edit = () => {
    let any = false;
    for (const g of W.mouths) {
      const n = Math.ceil(Math.max(no(add(g.goal.c, g.T.c, -1)) / 0.04, no(spinOf(g.T.Q, g.goal.Q, 1)) / 0.04));
      if (n) flatten();
      for (let i = 0; i < Math.min(n, 60); i++) {
        const A = W.mouths.map(g => ({ ...g })),
          e = 1 / (n - i),
          T0 = { c: g.T.c, Q: g.T.Q };
        g.T = {
          c: add(g.T.c, add(g.goal.c, g.T.c, -1), e),
          Q: mul(turn(spinOf(g.T.Q, g.goal.Q, 1), e), g.T.Q),
          V: z3(),
          O: z3()
        };
        g.on = true;
        drive(W.mouths.indexOf(g));
        any = true;
        meetings(W.mouths, 1);
        if (W.gap < SKIN * 0.98) {
          Object.assign(g.T, T0);
          Object.assign(g.goal, { c: T0.c.slice(), Q: T0.Q.slice() });
          drive(W.mouths.indexOf(g));
          break;
        }
        for (const b of W.balls) if (!b.pin) step1(b, b.x, A, W.mouths);
      }
    }
    if (any) W.refresh();
    return any;
  };
  // Plain copy of everything in the room, for undo, rewinding and links.
  const KEEP = 'cut fieldCut bend G speed bounce wall rub air calm frame phase t wires jam near gap'.split(' '),
    deep = v =>
      Array.isArray(v)
        ? v.map(deep)
        : v && typeof v == 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, deep(q)]))
          : v;
  W.save = () => ({
    world: deep(Object.fromEntries(KEEP.map(k => [k, W[k]]))),
    room: ROOM.slice(),
    mouths: deep(W.mouths),
    balls: W.balls.filter(b => !b.gone).map(({ trail, x0, w0, pend, run, v0, at, new: _, ...b }) => deep(b)),
    links: W.links.filter(l => !l.a.gone && !l.b.gone).map(l => deep({ ...l, a: l.a.id, b: l.b.id })),
    wheels: deep(W.wheels),
    bars: deep(W.bars),
    emitters: deep(W.emitters)
  });
  W.load = s => {
    const q = deep(s),
      by = new Map();
    Object.assign(W, { fieldCut: 0 }, q.world);
    W.hands.clear();
    W.mouths = q.mouths.map(g => ({ go: 1, ...g, dragged: false }));
    W.balls = q.balls.map(b => ({ ...b, trail: [], x0: b.x, pend: [], w0: [] }));
    for (const b of W.balls) {
      by.set(b.id, b);
      ids = Math.max(ids, b.id);
    }
    for (const b of W.balls) b.o = W.out(b.x);
    W.links = q.links.map(l => ({ ...l, a: by.get(l.a), b: by.get(l.b) }));
    W.wheels = q.wheels;
    W.bars = q.bars;
    W.emitters = q.emitters;
    W.wasMoving = true;
    W.refresh();
  };
  W.clear();
  return W;
};
if (typeof module != 'undefined') module.exports = World;
