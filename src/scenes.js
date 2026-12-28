// List of the scenes. The function `set` of a scene fills the room with plain data: mouths with their motions, bodies,
// wires and emitters. PATHS holds the motions too special for the sliders, as an offset c and a rotation R depending on
// the phase.
const smooth = t => {
  t = Math.max(0, Math.min(1, t));
  return t * t * t * (10 - 15 * t + 6 * t * t);
};
const ARM = 1.5;
const PATHS = (() => {
  const { turn, sc } = Field,
    rot = (ax, a) => turn(sc(ax, 1 / Math.hypot(...ax)), a),
    mod = (p, n) => ((p % n) + n) % n;
  return {
    // falls by `depth` in a second, waits and rises
    drop: (p, depth) => {
      const t = mod(p, 4.4);
      return { c: [0, 0, -depth * (t < 1 ? 0 : t < 2 ? smooth(t - 1) : t < 2.9 ? 1 : 1 - smooth((t - 2.9) / 1.1))] };
    },
    // falls 2.6: speeds up to 1.7 within 0.4 seconds, falls on at this speed and brakes within 0.12 seconds. Then rises
    stop: p => {
      const t = mod(p, 5),
        T1 = 0.4 + (2.6 - 0.34 - 0.102) / 1.7,
        u = Math.min(0.12, t - T1),
        z = t < 0.4 ? 2.125 * t * t : t < T1 ? 0.34 + 1.7 * (t - 0.4) : 0.34 + 1.7 * (T1 - 0.4 + u - (u * u) / 0.24);
      return { c: [0, 0, t < 3.8 ? -z : -2.6 * (1 - smooth((t - 3.8) / 1.2))] };
    },
    // slams down by `depth` in two seconds, waits and rises. The path 10 t^3 - 15 t^4 + 6 t^5 changes the acceleration as gently as
    // possible: it is zero at both ends and in the middle, where the portal is fastest.
    slam: (p, depth) => {
      const t = mod(p, 5) - 0.4;
      return { c: [0, 0, -depth * (t < 3 ? smooth(t / 2) : 1 - smooth((t - 3) / 1.5))] };
    },
    // turns on an arm around an axle ARM below, at one radian per second
    arm: Object.assign(p => ({ c: [ARM * Math.sin(p), 0, ARM * (Math.cos(p) - 1)], R: rot([0, 1, 0], p) }), {
      arm: ARM
    }),
    // slides to the left at the speed 1.4 while the cube falls in, waits and slides back
    side: p => {
      const t = Math.max(0, mod(p, 4.6) - 0.25),
        v = 1.4,
        a = 0.4,
        u = Math.min(t, 1.6),
        x = u < a ? (v * u * u) / 2 / a : u < 1.2 ? v * (u - a / 2) : 1.2 * v - (v * (1.6 - u) ** 2) / 2 / a;
      return { c: [-(t < 2.4 ? x : 1.2 * v * (1 - smooth((t - 2.4) / 1.6))), 0, 0] };
    },
    shake: p => ({ c: [0.55 * Math.sin(4 * p), 0, 0.3 * Math.sin(2.3 * p)] })
  };
})();
// How much farther the camera stands on an upright phone, so that everything that moves stays on the screen
const TALL = {
  swing: 1.44,
  stop: 1.05,
  plop: 1.2,
  shape: 1.05,
  side: 1.5,
  fall: 1.3,
  tumble: 1.25,
  sprinkler: 1.3,
  dominoes: 1.3
};
const SCENES = () => {
  const { add, sc, rel, turn, mul } = Field,
    PI = Math.PI,
    I = [1, 0, 0, 0, 1, 0, 0, 0, 1],
    Z = [0, 0, 0],
    rot = (ax, a) => turn(sc(ax, 1 / Math.hypot(...ax)), a),
    UP = I,
    DOWN = rot([1, 0, 0], PI),
    TWIST = [0, -1, 0, 1, 0, 0, 0, 0, 1],
    faceX = rot([0, 1, 0], PI / 2),
    faceMX = rot([0, 1, 0], -PI / 2),
    FLOOR = r => -4.3 + r;
  const floating = (W, n, seed = 1) => {
    let s = (seed * 7919) % 233280;
    const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const P = [];
    for (let k = 0; k < 4000 && P.length < n; k++) {
      const x = [(r() * 2 - 1) * 1.9, (r() * 2 - 1) * 1.5, (r() * 2 - 1) * 2.9];
      if (
        P.every(p => Math.hypot(...add(p, x, -1)) > 0.7) &&
        W.mouths.every(g => {
          const q = rel(g, x);
          return Math.hypot(Math.hypot(q[0], q[1]) - 1, q[2]) > 0.4;
        })
      )
        P.push(x);
    }
    P.forEach((x, i) => W.ball(x, Z, i % 4));
  };
  // Drops the ball again from its start after it has come to rest.
  const again = (W, ball) => W.addEmitter({ rest: true, every: 1, start: true, list: [ball] });
  // Threads beads on straight wires along the axis d. The wires push the beads sideways and do no work on them. They
  // disappear once a mouth is moved by hand.
  const strung = (W, B, wires, d) => {
    W.bars = wires.map(([a, b]) => ({ a, b, r: 0.016, hue: 1 }));
    W.wires = { d, at: wires.map(w => w[0]) };
    for (const b of B) b.wire = true;
  };
  const L = [];
  let count = 0; // for the names of the ropes
  const scene = (group, id, name, say, set, o = {}) =>
    L.push({ group, id, name, say, set, view: [0.32, 0.44, 1], tall: TALL[id] || 1, ...o });
  // The scenes in the order of the menu.
  scene(
    'Paradoxes',
    'swing',
    'Swinging portal',
    'The orange portal swings on an arm over a floating cube. The cube leaves the blue portal almost straight and spins the same way as the arm, but slower.',
    W => {
      const from = -2,
        axle = [-1.65, 0, -0.9],
        w = 1.8;
      W.G = [0, 0, 0];
      W.setMouth(0, add(axle, [0, 0, ARM]), faceX);
      W.setMouth(1, [1.95, 0, -3.2], DOWN);
      W.move(0, { prog: 'arm', pace: w });
      W.mouths[0].at.prog = from;
      // each turn the cube is at another place on the arm
      const list = [0.38, 0, -0.38].map((r, i) => ({
        kind: 'cube',
        x: add(axle, [0, 0, ARM + r]),
        hue: 1 + i,
        size: 0.85,
        wait: -from - 0.3
      }));
      W.addEmitter({ sync: true, every: 2 * PI, off: -from, start: true, clear: true, cycle: true, list });
    },
    { angle: true, view: [0.32, 0.4, 1.12], look: [0, 0, -0.8] }
  );
  // Three cubes, 0.45 above, at and below the place where the orange portal stops.
  const halfway = (W, shape) => {
    W.G = [0, 0, 0];
    W.setMouth(0, [-1.12, 0, 1.1], rot([0, 0, 1], 0.4));
    W.setMouth(1, [1.12, 0, -1.5], TWIST);
    W.move(0, { prog: 'stop' });
    const list = [
      [0.45, 0.27, 0.45],
      [0, 0, 0],
      [-0.45, -0.27, -0.45]
    ].map(([x, y, z], i) => ({ kind: 'cube', x: [x - 1.12, y, z - 1.5], hue: i, size: 0.8, wait: 0.55 }));
    W.addEmitter({ sync: true, every: 5, off: 0.05, start: true, clear: true, list, shape });
  };
  scene(
    'Paradoxes',
    'stop',
    'Stopped halfway',
    'The orange portal stops halfway over the middle cube, which comes out at 50% of the portal’s speed. If you raise the blue portal, all cubes come out slower.',
    W => halfway(W),
    { look: [0, 0, -0.5], percent: 1.7 }
  );
  scene(
    'Paradoxes',
    'plop',
    'Falling portal',
    'The orange portal moves down over a floating cube. The cube leaves the blue portal at the speed of the orange one.',
    W => {
      W.G = [0, 0, 0];
      W.setMouth(0, [-1.12, 0, 1.6], rot([0, 0, 1], 0.4));
      W.setMouth(1, [1.12, 0, -1.9], TWIST);
      W.move(0, { prog: 'stop' });
      const cube = { kind: 'cube', x: [-1.12, 0, 0], hue: 1, Q: rot([0, 0, 1], 0.5), wait: 0.55 };
      W.addEmitter({ sync: true, every: 5, off: 0.05, start: true, clear: true, list: [cube] });
    },
    { look: [0, 0, -0.3], percent: 1.7 }
  );
  scene(
    'Paradoxes',
    'slam',
    'Slamming portal',
    'The orange portal slams down over a block near the floor. It is already slowing down there, so the block only plops out.',
    W => {
      W.setMouth(0, [-2.8, 0, 2.2], UP);
      W.setMouth(1, [0.2, 0, -2.5], rot([0, 1, 0], PI / 4));
      W.move(0, { prog: 'slam' });
      W.bars.push({ a: [-2.8, 0, -4.3], b: [-2.8, 0, -4.06], r: 0.05, hue: 1 });
      // the block rests on the stand until the portal reaches it
      W.addEmitter({ sync: true, every: 5, off: 0, start: true, clear: true, list: [{ kind: 'cube', x: [-2.8, 0, -3.74], hue: 2, wait: 1.85 }] });
    },
    { look: [0, 0, -0.5] }
  );
  scene(
    'Paradoxes',
    'launch',
    'Launched block',
    'The orange portal slams down over a block on a post. It is fastest there, so the block flies out of the tilted blue portal.',
    W => {
      W.setMouth(0, [-2.8, 0, 2.2], UP);
      W.setMouth(1, [0.2, 0, -2.5], rot([0, 1, 0], PI / 4));
      W.move(0, { prog: 'slam' });
      W.bars.push({ a: [-2.8, 0, -4.3], b: [-2.8, 0, -1.33], r: 0.05, hue: 1 });
      // the block rests on the post until the portal reaches it
      W.addEmitter({ sync: true, every: 5, off: 0, start: true, clear: true, list: [{ kind: 'cube', x: [-2.8, 0, -1], hue: 2, wait: 1.34 }] });
    },
    { look: [0, 0, -0.5] }
  );
  scene(
    'Paradoxes',
    'side',
    'Sliding portal',
    'The orange portal slides to the left under a falling cube. The cube flies out of the blue portal towards the right.',
    W => {
      W.setMouth(0, [-0.6, 0, -2.6], UP);
      W.setMouth(1, [1.45, 0, -2.6], DOWN);
      W.move(0, { prog: 'side' });
      const cube = { kind: 'cube', x: [-1.45, 0, -0.9], hue: 1, size: 0.9 };
      W.addEmitter({ sync: true, every: 4.6, off: 0, start: true, clear: true, list: [cube] });
    },
    { view: [0.32, 0.4, 1.1], look: [0, 0, -0.7] }
  );
  scene(
    'Paradoxes',
    'shape',
    'Flat or half-sphere?',
    'The opening of the portals switches between a flat disc and a half-sphere. The cubes come out at the same speeds with both.',
    W => halfway(W, [PI / 2, 0]),
    { look: [0, 0, -0.5], percent: 1.7 }
  );
  scene(
    'Paradoxes',
    'twist',
    'Spinning portal',
    'The blue portal spins and throws the balls out sideways. The white marks show the same point on both rings.',
    W => {
      W.move(1, { wheel: 3.2 });
      const n = 4;
      for (let i = 0; i < n; i++)
        W.ball([0.3 * Math.cos((i * PI) / 2), 0.3 * Math.sin((i * PI) / 2), 0.9], [0, 0, -1.5], i % 4, { tail: 1.6 });
    },
    { view: [0.32, 0.6, 1] }
  );
  scene(
    'Gravity',
    'fall',
    'Endless fall',
    'The ball falls through the portals again and again without getting faster. Gravity is weak between them, and just below the upper portal it even points up.',
    W => {
      W.ball([0, 0, 0.9], [0, 0, -1.5], 0, { tail: 2.4 });
      W.ball([-2.1, 0.9, FLOOR(0.13)], Z, 1);
      W.ball([1.9, 1.5, FLOOR(0.13)], Z, 2);
      W.ball([0.25, -2.75, FLOOR(0.13)], Z, 3);
    },
    {}
  );
  scene(
    'Gravity',
    'leak',
    'Gravity through a portal',
    'The arrows show which way things fall. Gravity passes through the portals, so it also pulls sideways near the blue one.',
    W => {
      W.setMouth(0, [0.59633, 0, -2.3], rot([0, 1, 0], 0.08885));
      W.setMouth(1, [-1.7, 0, 0.04987], faceMX);
      again(W, { x: [0.78561, 0, 0.51036], hue: 0, tail: 3.4 });
    },
    { look: [0, 0, -0.4] }
  );
  scene(
    'Gravity',
    'wells',
    'Down one, up the other',
    'The ball falls into the orange portal, rises out of the blue one to the height where it started, and falls back.',
    W => {
      const x = 1.3;
      W.bounce = 1;
      W.setMouth(0, [-x, 0, -1.4], UP);
      W.setMouth(1, [x, 0, -1.4], DOWN);
      const wire = x => [
        [x, 0, -1.4],
        [x, 0, 1.8]
      ];
      strung(W, [W.ball([-x, 0, 1.2], Z, 0, { tail: 0.9 })], [wire(-x), wire(x)], 2);
    }
  );
  scene(
    'Gravity',
    'wheel',
    'Can it run forever?',
    'Falling beads turn the wheel. Every hit costs energy and the portals do not replace it, so the wheel stops.',
    W => {
      W.setMouth(1, [0, 0, 1.4], UP); // not turned against the other one, so that the wire goes on straight
      W.addWheel([-0.62, 0, 0], [0, 1, 0], 6, 0.76);
      const x = 0.2,
        B = [];
      for (let i = 0; i < 6; i++)
        B.push(W.ball([x, 0, 1.25 - 0.46 * i], [0, 0, -1.9], [0, 2, 3][i % 3], { tail: 0.35 }));
      strung(
        W,
        B,
        [
          [
            [x, 0, -1.4],
            [x, 0, 1.4]
          ]
        ],
        2
      );
    }
  );
  scene(
    'Portals in portals',
    'rope',
    'Endless rope',
    'A closed rope runs through both portals. Gravity pulls on it, but it keeps moving at the same speed.',
    W => {
      const n = 12,
        d = 2.8 / n,
        part = 's' + ++count,
        B = Array.from({ length: n }, (_, i) =>
          W.ball([0, 0, 1.4 - d * (i + 0.5)], [0, 0, -0.8], 0, { part, r: 0.07 })
        );
      B.forEach((b, i) => {
        const l = W.link(b, B[(i + 1) % n], d);
        if (i == n - 1) l.w = [0];
      });
      B.forEach((b, i) => (b.hue = [0, 0, 0, 2, 2, 2][i % 6]));
      W.links.forEach(l => (l.hue = 1));
    }
  );
  scene(
    'Moving space',
    'tumble',
    'Tumbling portal',
    'The blue portal tumbles like a coin. The balls around it start to move although nothing touches them.',
    W => {
      W.G = [0, 0, 0];
      W.setMouth(0, [0, 0, -2.3], rot([1, 0, 0], 0.35));
      W.setMouth(1, [0, 0, 0.9], rot([0, 0, 1], 0.4));
      W.move(1, { tumble: 3 });
      floating(W, 9, 5);
    }
  );
  scene(
    'Moving space',
    'station',
    'Space station',
    'Both portals circle the room, and the camera turns with them. The arrows show how the balls are pushed outwards.',
    W => {
      W.G = [0, 0, 0];
      W.setMouth(0, [-1.15, 0, -0.9], rot([0, 1, 0], 0.7));
      W.setMouth(1, [1.15, 0, 0.9], rot([0, 1, 0], 0.7));
      W.move(0, { orbit: 1.25 });
      W.move(1, { orbit: 1.25 });
      W.frame = 1;
      const list = [-1.1, 0.9, 0, 1.7, -1.9].map((z, n) => ({
        x: [0.35 * Math.cos(2.4 * n), 0.35 * Math.sin(2.4 * n), z],
        tail: 0.9
      }));
      W.addEmitter({ every: 0.55, cycle: true, turning: true, keep: 9, list });
    },
    { view: [0, 0.35, 1] }
  );
  scene(
    'Portals in portals',
    'self',
    'Portal through itself',
    'The blue portal moves into the orange one and comes out of its own opening.',
    W => {
      W.G = [0, 0, 0];
      W.setMouth(0, [0, 0, -1.3], rot([1, 0, 0], 0.25));
      W.setMouth(1, [-0.05, 0, 0.35], faceX);
      W.move(1, { slide: 1.1, amp: 0.75 });
      floating(W, 4, 6);
    }
  );
  scene(
    'Portals in portals',
    'well',
    'Endless well',
    'The portals face each other. Looking down between them, you see their rings again and again.',
    W => {
      W.setMouth(0, [0, 0, -1], UP);
      W.setMouth(1, [0, 0, 1.3], rot([0, 0, 1], 0.35));
      W.ball([0.45, 0, 0], [0, 0, -1.1], 0, { tail: 0.9 });
      W.ball([-0.4, 0.3, 0.6], [0, 0, -1.1], 2, { tail: 0.9 });
    },
    { view: [0.32, 1.42, 0.13], look: [0, 0, -0.35], lens: 0.42, threads: false }
  );
  scene(
    'Play',
    'empty',
    'Empty room',
    'There are only two portals here. Choose a toy to throw, or press and hold the floor or a wall to put something there.',
    W => {
      W.setMouth(0, [-1.15, 0, -2.4], UP);
      W.setMouth(1, [1.15, 0, 1.4], rot([0, 1, 0], -0.9));
    }
  );
  scene(
    'Play',
    'pendulum',
    'Long pendulum',
    'The pendulum hangs from the ceiling, goes through the orange portal and swings below the blue one.',
    W => {
      const o = [1.08, 0, 2.1],
        b = [-1.08, 0, 1.5];
      W.setMouth(0, o, UP);
      W.setMouth(1, b, TWIST);
      const n = 20,
        d = 0.24,
        X = Array.from({ length: n }, (_, i) => [o[0], 0, 4.1 - d * i]),
        part = 's' + ++count,
        B = X.map((x, i) => {
          const last = i == n - 1;
          return W.ball(
            x[2] > o[2] ? x : [b[0], 0, x[2] - o[2] + b[2]],
            x[2] > o[2] || i < 15 ? Z : [0.5 * (i - 14), 0, 0],
            last ? 0 : 1,
            {
              part,
              soft: true,
              r: last ? 0.17 : 0.06,
              w: last ? 5 : 1,
              pin: !i,
              lead: last
            }
          );
        });
      for (let i = 1; i < n; i++)
        W.link(B[i - 1], B[i], d, { r: 0.03, ...(X[i - 1][2] > o[2] && X[i][2] <= o[2] && { w: [0] }) });
    },
    { view: [0.42, 0.12, 1.14] }
  );
  scene(
    'Play',
    'sprinkler',
    'Sprinkler',
    'Balls pour into the orange portal. The blue portal turns and sprays them around the room.',
    W => {
      W.wall = 0.5;
      W.setMouth(0, [-1.6, 0, -2.6], UP);
      W.setMouth(1, [1, 0, 0.6], rot([1, 0, 0], PI / 2 - 0.5));
      W.move(1, { turn: 2.2 });
      W.addEmitter({
        every: 0.12,
        keep: 45,
        start: true,
        list: [{ x: [-1.6, 0, 2.6], v: [0.1, 0, -5], size: 0.75, tail: 0.5 }],
        fan: true
      });
    }
  );
  scene(
    'Play',
    'dominoes',
    'Dominoes',
    'The falling row of dominoes goes into the blue portal and continues from the orange one.',
    W => {
      W.setMouth(0, [-2.2, 1, -3.2], mul(rot([0, 0, 1], -0.5), faceX));
      W.setMouth(1, [2.4, -1.2, -3.2], mul(rot([0, 0, 1], -0.5), faceX));
      W.G = [0, 0, -9.8];
      for (let i = 0; i < 12; i++) {
        // the row goes on through the portal in equal steps. The one in the middle leans over and starts the fall, with a gap behind it
        const u = (i + 0.5) / 12,
          lean = i == 6 ? 0.35 : 0;
        if (i != 5)
          W.spawn('domino', [-2.2 + 4.6 * u, 1 - 2.2 * u, -3.75 + 0.12 * lean], Z, {
            hue: i % 4,
            size: 1.35,
            Q: mul(rot([0.431, 0.902, 0], lean), rot([0, 0, 1], 1.125)),
            wait: lean ? 0.8 : 0
          });
      }
    },
    { view: [0.32, 0.5, 0.95], look: [0.1, -0.2, -2.9] }
  );
  scene(
    'Play',
    'cradle',
    "Newton's cradle",
    'Every knock goes through the portals and comes back at the other end of the row.',
    W => {
      W.G = [0, 0, 0];
      W.bounce = 1;
      W.setMouth(0, [-1.7, 0, 0], faceX);
      W.setMouth(1, [1.7, 0, 0], faceX);
      const B = [];
      for (let i = 0; i < 5; i++) B.push(W.ball([-0.55 + 0.275 * i, 0, 0], Z, i % 4, { tail: 0.5 }));
      B.push(W.ball([1.3, 0, 0], [1.6, 0, 0], 0, { tail: 0.5 }));
      strung(
        W,
        B,
        [
          [
            [-1.7, 0, 0],
            [1.7, 0, 0]
          ]
        ],
        0
      );
    },
    { view: [0.75, 0.4, 1] }
  );
  return L;
};
if (typeof module != 'undefined') module.exports = { SCENES, PATHS };
