// Measures the main results and writes them to data/*.csv. Run it with: node tools/measure.js
// A word after the command limits it to one part: stop, fall or field.
// Lengths are in units of the portal radius, times in seconds.
const { mk, LIB } = require('../src/load.js'),
  { turn } = Field,
  fs = require('fs'),
  path = require('path'),
  save = (name, head, rows) => {
    fs.writeFileSync(path.join(__dirname, '../data', name), [head, ...rows].map(r => r.join(',')).join('\n') + '\n');
    console.log(name, rows.length, 'rows');
  },
  size = v => Math.hypot(...v),
  range = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => +(a + i * d).toFixed(3)),
  part = process.argv[2];

// A portal comes down over a resting ball at V and brakes within `brake` seconds. The other portal rests at the height
// `up` above the stopping place, 2.24 radii to the side. `above` is the height of the ball above the stopping place.
// Returns the upward speed of the ball in units of V.
const stopped = (above, up, brake = 0.05, V = 1.7, bend = 0) => {
  const W = mk(),
    T1 = 1.2,
    way = V * 0.2 + V * (T1 - 0.4) + (V * brake) / 2,
    top = 2;
  W.clear();
  W.G = [0, 0, 0];
  W.bend = bend;
  W.PATHS.test = t => {
    const u = Math.min(brake, Math.max(0, t - T1));
    return {
      c: [
        0,
        0,
        -(t < 0.4 ? (V * t * t) / 0.8 : V * 0.2 + V * (Math.min(t, T1) - 0.4) + V * u - (V * u * u) / 2 / brake)
      ]
    };
  };
  W.setMouth(0, [-1.12, 0, top]);
  W.setMouth(1, [1.12, 0, top - way + up]);
  W.move(0, { prog: 'test' });
  // the ball stays pinned until the portal moves evenly, because the start of the portal would push it
  const b = W.ball([-1.12, 0, top - way + above], [0, 0, 0], 0, { pin: true, until: 0.6 });
  W.begin();
  for (let i = 0; i < 120; i++) W.step(1 / 60);
  return b.v[2] / V;
};
if (!part || part == 'stop') {
  const heights = [-2, -1, 0, 1, 2];

  save(
    'stop.csv',
    ['ball_above_stop', ...heights.map(h => 'other_portal_at_' + h)],
    range(-1, 0.9, 0.1).map(d => [d, ...heights.map(h => stopped(d, h).toFixed(4))])
  );
  save(
    'surface.csv',
    ['ball_above_stop', 'flat', 'half_sphere'],
    range(-0.8, 0.8, 0.2).map(d => [d, stopped(d, 0).toFixed(4), stopped(d, 0, 0.05, 1.7, 1).toFixed(4)])
  );
  save(
    'height.csv',
    ['other_portal_above_stop', 'speed_ball_halfway'],
    range(-2.4, 2.4, 0.2).map(h => [h, stopped(0, h).toFixed(4)])
  );
}

// A ball falls through the portals again and again, with and without gravity passing through them.
const fall = calm => {
  const W = mk(),
    v = [];
  W.clear();
  LIB.find(s => s.id == 'fall').set(W);
  W.calm = calm;
  W.begin();
  for (let i = 0; i < 1200; i++) {
    W.step(1 / 60);
    if (i % 2) v.push(size(W.balls[0].v));
  }
  return v;
};
if (!part || part == 'fall') {
  const a = fall(true),
    b = fall(false);
  save(
    'fall.csv',
    ['time', 'speed', 'speed_with_gravity_as_in_the_games'],
    a.map((v, i) => [((i + 1) / 30).toFixed(3), v.toFixed(4), b[i].toFixed(4)])
  );
}

// Gravity on an upright plane through both portals, in units of the gravity far away.
const field = (name, c1, Q1, c2, Q2) => {
  const W = mk(),
    rows = [];
  W.clear();
  W.G = [0, 0, -1];
  W.setMouth(0, c1, Q1);
  W.setMouth(1, c2, Q2);
  W.begin();
  const F = Field(6, 7, 14),
    S = F.now(W.mouths.map(g => ({ c: g.c, Q: g.Q, V: [0, 0, 0], O: [0, 0, 0], a: [0, 0, 0], dO: [0, 0, 0] })), W.G, W.cut);
  for (const x of range(-4, 4, 0.1))
    for (const z of range(-4, 4, 0.1)) {
      const p = [x, 0.001, z];
      rows.push([x, z, ...W.pull(p), F.field(S, p, F.angles(S, p)).pot + z].map(q => +q.toFixed(5)));
    }
  save(name, ['x', 'z', 'gx', 'gy', 'gz', 'potential'], rows);
};
if (!part || part == 'field') {
  field('field_above.csv', [0, 0, -1.55], undefined, [0, 0, 1.55], undefined);
  field('field_sideways.csv', [1, 0, -1.55], undefined, [-1.55, 0, 1], turn([0, 1, 0], Math.PI / 2));
}
