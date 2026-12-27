// Plays with every scene like an impatient child: pulls the mouths and things around at random, throws in a doll, a rope and a ball.
// Nothing may get lost or leave the room, and a room that is saved and loaded again must go on like the original.
//
//   node check/toy.js [scene ...]
const { mk, LIB } = require('../src/load.js'),
  { add, sc } = Field,
  no = v => Math.hypot(...v),
  only = process.argv.slice(2),
  DT = 1 / 60;
let s = 77;
const r = (a = 1) => (((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1) * a,
  pick = L => L[Math.floor(((r() + 1) / 2) * L.length)],
  bad = new Set(),
  all = [],
  slow = [],
  apart = [];
const play = (W, times) => {
  const step = n => {
    for (let i = 0; i < n; i++) {
      const t = performance.now();
      W.step(DT);
      times.push(performance.now() - t);
    }
  };
  for (let h = 0; h < 4; h++) {
    const g = W.mouths[h & 1],
      ball = pick(W.balls.filter(b => !b.gone)),
      to = [r(2), r(2), r(3)],
      way = add(to, g.goal.c, -1),
      from = g.goal.c;
    if (ball) W.hold('finger', ball, ball.x);
    g.dragged = true;
    for (let i = 1; i <= 24; i++) {
      g.goal.c = add(from, way, i / 24);
      if (ball) W.moveHand('finger', add(ball.x, [r(0.3), r(0.3), r(0.3)]));
      step(1);
    }
    g.dragged = false;
    W.letGo('finger');
    const at = [r(2), 3, r(2)];
    if (h < 3) W.spawn(['person', 'rope', 'ball'][h], at, W.aim(at, [0, 0, 0], h & 1, 8), { thrown: true });
    step(30);
  }
};
for (const S of LIB) {
  if (only.length && !only.includes(S.id)) continue;
  const W = mk(),
    times = [];
  W.clear();
  S.set(W);
  W.begin();
  play(W, times);
  for (const b of W.balls) if (!b.x.every(Number.isFinite) || no(b.x) > 12) bad.add(S.id + ': a ball got lost');
  for (const g of W.mouths) if (!g.c.every(Number.isFinite) || no(g.c) > 8) bad.add(S.id + ': a mouth got lost');
  const V = mk();
  V.load(JSON.parse(JSON.stringify(W.save())));
  for (let i = 0; i < 60; i++) (W.step(DT), V.step(DT));
  const d = Math.max(0, ...W.balls.map((b, i) => (V.balls[i] ? no(add(b.x, V.balls[i].x, -1)) : 9)));
  apart.push([S.id, d]);
  if (d > 5e-2) bad.add(S.id + ': the loaded room goes on differently');
  all.push(...times);
  slow.push([S.id, times.sort((a, b) => a - b)[times.length >> 1]]);
}
all.sort((a, b) => a - b);
const most = (L, f, n) =>
  [...L]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => `${k} ${f(v)}`)
    .join(', ');
console.log(`${slow.length} scenes. ${bad.size ? 'Failures: ' + [...bad].join(', ') : 'No failures'}.`);
console.log(
  `Time per step: median ${all[all.length >> 1].toFixed(1)} ms, 99th percentile ${all[Math.floor(all.length * 0.99)].toFixed(1)} ms. Slowest: ${most(slow, v => v.toFixed(1), 5)} ms.`
);
console.log(
  `Saved and loaded rooms, largest difference in place one second later: ${most(apart, v => v.toExponential(1), 3)}.`
);
process.exitCode = bad.size ? 1 : 0;
