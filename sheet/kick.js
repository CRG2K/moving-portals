// A ball at rest near a portal that suddenly starts turning (or moving) takes on the motion of space, -A. Compares both.
const { mk, Field } = require('../src/load.js');
const { turn } = Field, faceX = turn([0, 1, 0], Math.PI / 2), D = 3.75;
const sm = (t, a) => (t < 0 ? 0 : t < a ? (t * t) / 2 / a : t - a / 2);
for (const kind of ['move', 'turn']) for (const at of [[D / 2 + 0.3, 0, 0], [D / 2 + 0.3, 0, 0.5], [D / 2 + 0.8, 0, -0.4], [D / 2 - 0.4, 0, 0.3], [0, 0, 1.5], [D / 2, 0, 1.6]]) {
  const W = mk(); W.clear(); W.G = [0, 0, 0];
  W.setMouth(0, [-D / 2, 0, 0], faceX); W.setMouth(1, [D / 2, 0, 0], faceX);
  const w = 0.2, a = 0.05;
  for (const [n, s] of [['b', -1], ['o', 1]]) W.PATHS[n] = p => (kind == 'move' ? { c: [s * 0.5 * w * sm(p - 0.3, a), 0, 0] } : { c: [0, 0, 0], R: turn([0, 1, 0], -s * w * sm(p - 0.3, a)) });
  W.move(0, { prog: 'b' }); W.move(1, { prog: 'o' });
  const b = W.ball(at.slice(), [0, 0, 0], 1, { r: 0.05 }); W.begin();
  while (W.t === undefined ? (W.n = (W.n || 0) + 1) < 26 : W.t < 0.42) W.step(1 / 60);
  const A = W.fields[1].field(W.fields[1].now(W.mouths, [0, 0, 0], 0), b.x).A;
  console.log(kind, 'at', at.map(v => v.toFixed(2)).join(' '), '| ball', [b.v[0] / w, b.v[2] / w].map(v => v.toFixed(2)).join(' '), '| space', [-A[0] / w, -A[2] / w].map(v => v.toFixed(2)).join(' '));
}
