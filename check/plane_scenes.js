// Runs every 2D scene with straight openings and with half circles to either side, and compares the places of all things. The field is
// solved separately for each shape. After a cut or a hard landing small differences grow, so the scenes `fast`,
// `slow` and `cut` have wider limits.
//
//   node check/plane_scenes.js
const load = path => {
  const m = { exports: {} };
  new Function('module', 'document', require('fs').readFileSync(__dirname + path, 'utf8'))(m, document);
  return m.exports;
};
global.window = global;
global.document = { createElement: () => ({ getContext: () => ({}) }) };
window.PL = require('../src/plane.js');
const Flatland = load('/../src/flatland.js'),
  { add, mul, con, no } = PL,
  LIMIT = { fast: 0.12, slow: 0.3, cut: 0.3 },
  start = (id, h) => {
    const F = Flatland({ getContext: () => ({}) }, PL);
    F.load(id);
    F.wide(h);
    return F;
  },
  things = F => F.bodies.filter(b => !b.fixed && !b.gone);
let bad = 0;
for (const { id } of start('fast', 0).scenes)
  for (const h of [1, -1]) {
    const A = start(id, 0),
      B = start(id, h);
    let far = 0,
      count = true;
    for (let i = 0; i < 300; i++) {
      A.step(1 / 60);
      B.step(1 / 60);
      const L = things(B);
      count &&= L.length == things(A).length;
      things(A).forEach((q, j) => {
        if (!L[j]) return;
        // a thing in the opening can be at one portal in one run and at the other portal in the other run
        const x = L[j].x,
          images = [0, 1].map(k => add(B.g[1 - k].c, mul(mul(B.g[1 - k].e, con(B.g[k].e)), add(x, B.g[k].c, -1))));
        far = Math.max(far, Math.min(...[x, ...images].map(y => no(add(q.x, y, -1)))));
      });
    }
    const ok = count && far < (LIMIT[id] || 0.03);
    bad += !ok;
    console.log(id.padEnd(8), h > 0 ? 'up  ' : 'down', 'largest distance in 5 seconds: ' + (100 * far).toFixed(2) + '% of the half width', ok ? '' : 'TOO MUCH');
  }
console.log(bad ? bad + ' cases failed' : 'All shapes give the same motion within the limits');
process.exitCode = bad ? 1 : 0;
