// Which way and how fast does space turn next to a spinning portal? A small cube floats at rest, free to turn, while one portal
// starts to spin like a coin. A pull through its centre keeps it at its place and cannot turn it. The cube then has to turn at
// the rate -w of the field at this place. The motion of the cube comes from the forces on its eight corners only.
const { mk, Field } = require('../src/load.js'),
  { add, sc, dot, cr, turn } = Field,
  SPIN = 1, // radians per second, around the z axis
  PLACES = [
    [2.225, 0.3, 0], // in front of the spinning portal, which stands at x = 1.875
    [1.525, -0.4, 0],
    [2.5, 1.1, 0],
    [1.0, 0.8, 0],
    [0, 0.5, 0],
    [3.6, 0, 0],
    [-1.525, 0.3, 0], // in front of the portal at rest, at x = -1.875
    [-2.225, -0.4, 0],
    [-3, 1, 0]
  ];
let bad = 0;
console.log('place'.padEnd(20), 'turning rate of the cube, share of the spin   -w of the field');
for (const x of PLACES) {
  const W = mk(),
    face = turn([0, 1, 0], Math.PI / 2);
  // at rest for 0.1 s, then up to the full spin within 0.2 s
  W.PATHS.start = p => {
    const u = Math.max(0, Math.min(1, (p - 0.1) / 0.2));
    return { c: [0, 0, 0], R: turn([0, 0, 1], SPIN * (0.2 * (u * u * u - (u * u * u * u) / 2) + Math.max(0, p - 0.3))) };
  };
  W.G = [0, 0, 0];
  W.setMouth(0, [-1.875, 0, 0], face);
  W.setMouth(1, [1.875, 0, 0], face);
  W.move(1, { prog: 'start' });
  W.begin();
  W.spawn('cube', x, [0, 0, 0], { size: 0.25 });
  const B = W.balls,
    mean = k => sc(B.reduce((s, b) => add(s, b[k]), [0, 0, 0]), 1 / 8);
  for (let i = 0; i < 24; i++) {
    const c = mean('x'),
      v = mean('v'),
      a = add(sc(add(x, c, -1), 900), v, -60);
    for (const b of B) b.pull = a;
    W.step(1 / 60, 1);
  }
  const c = mean('x'),
    v = mean('v'),
    [L, I] = B.reduce(
      ([L, I], b) => {
        const r = add(b.x, c, -1);
        return [add(L, cr(r, add(b.v, v, -1))), I + (2 / 3) * dot(r, r)];
      },
      [[0, 0, 0], 0]
    ),
    cube = L[2] / I / SPIN,
    field = -W.fieldsAt([x])[0].w[2] / SPIN;
  if (Math.abs(cube - field) > 0.02) bad++;
  console.log(x.join(', ').padEnd(20), cube.toFixed(3).padStart(8), ' '.repeat(36), field.toFixed(3).padStart(8));
}
console.log(bad ? bad + ' places differ by more than 0.02' : 'The cube turns with the field at every place.');
process.exitCode = bad ? 1 : 0;
