// Looks for throws that go through the spinning portal and leave the picture before the film starts again.
const { run } = require('../sheet/paths.js'), W = 2 * Math.PI / 10, inside = p => Math.abs(p[0]) < 6 && Math.abs(p[1]) < 3.4;
const angle = t => W * (2 + Math.max(0, t - 5.5));
module.exports = { angle };
if (require.main === module) for (const v of [0.9, 1.1, 1.3]) for (const y of [-0.8, -0.3, 0.3, 0.8]) for (let f = 8.2; f < 13; f += 1.2) {
  const r = run({ c: () => 1.875, a: t => angle(t + f), v0: [-v, 0], T: 19, x0: [6.1, y], h: 1 / 30 }), end = r.findIndex((p, i) => i > 20 && !inside(p)), pass = r.map((p, i) => i && p[3] != r[i - 1][3] && i < end ? (i / 30).toFixed(1) + 's y ' + r[i - 1][1].toFixed(2) : 0).filter(Boolean);
  if (pass.length && end > 0 && f + end / 30 < 27.7) console.log('v', v, 'y', y, 'from', f.toFixed(1), 'leaves after', (end / 30).toFixed(1), 'at', r[end].slice(0, 2).map(q => q.toFixed(1)).join(','), pass.join(' ; '));
}
