// Goes through the film of the spinning portal on the sheet in steps of 1/60 s. The drawn sheet must move without jumps and without
// kinks, the film must close, and no triangle of the flat slice may be upside down.
const { Turning } = require('../src/sheet.js'),
  D = require('../src/turning.json'),
  S = Turning(D, { D0: 3.75 }),
  END = 28,
  W = (2 * Math.PI) / 10,
  angle = t => {
    const q = Math.min(1, Math.max(0, (t - 1.5) / 4));
    return W * (4 * (q ** 3 - q ** 4 / 2) + Math.max(0, t - 5.5));
  },
  n = 3 * D.own.length,
  shape = t => (S.build(t, angle(t)), S.P.slice(0, n)),
  moves = [],
  kinks = [];
let a, b;
for (let i = 0; i < END * 60; i++) {
  const c = shape(i / 60);
  let move = 0,
    kink = 0;
  if (a)
    for (let e = 0; e < n; e += 3) {
      move = Math.max(move, Math.hypot(c[e] - b[e], c[e + 1] - b[e + 1], c[e + 2] - b[e + 2]));
      kink = Math.max(kink, Math.hypot(...[e, e + 1, e + 2].map(j => a[j] - 2 * b[j] + c[j])));
    }
  moves.push([move, i / 60]);
  kinks.push([kink, i / 60]);
  a = b;
  b = c;
}
const first = shape(8),
  last = shape(END),
  gap = first.reduce((m, v, i) => Math.max(m, Math.abs(v - last[i])), 0),
  { V, T } = S;
let down = 0;
for (let e = 0; e < T.length; e += 3) {
  const [x, y, z] = [9 * T[e], 9 * T[e + 1], 9 * T[e + 2]];
  if ((V[y + 6] - V[x + 6]) * (V[z + 7] - V[x + 7]) - (V[y + 7] - V[x + 7]) * (V[z + 6] - V[x + 6]) < -2e-6) down++;
}
const top = L => L.reduce((m, q) => (q[0] > m[0] ? q : m)),
  say = ([v, t], limit) => `${v.toFixed(3)} at ${t.toFixed(2)} s, limit ${limit}`;
console.log(`Largest move between two pictures ${say(top(moves), 0.25)}. Largest kink ${say(top(kinks), 0.1)}.`);
console.log(`Gap where the film starts again ${gap.toFixed(4)}. Triangles upside down: ${down}.`);
process.exitCode = top(moves)[0] > 0.25 || top(kinks)[0] > 0.1 || gap > 1e-3 || down ? 1 : 0;
