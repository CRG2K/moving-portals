// Prints the gravity around a pair of portals. Run it with: node examples/gravity.js
// Lengths are in units of the portal radius. The z axis points up.
const { mk } = require('../src/load.js');
const room = mk();
room.clear();
room.G = [0, 0, -9.8]; // gravity far from the portals
room.setMouth(0, [0, 0, -2]); // centre of the first portal, facing up
room.setMouth(1, [0, 0, 2]); // centre of the second portal
room.begin();
for (const x of [
  [0, 0, 0],
  [0, 0, 1.5],
  [2, 0, 2],
  [6, 0, 0]
])
  console.log(
    'at',
    x.join(', ').padEnd(9),
    'a ball accelerates by',
    room
      .pull(x)
      .map(v => v.toFixed(2))
      .join(', ')
  );

// a portal moving up and down, and a ball falling through it
room.G = [0, 0, -3];
room.move(1, { dir: [0, 0, 1], amp: 0.5, slide: 2 * Math.PI });
const ball = room.ball([0, 0, 0], [0, 0, 0]);
for (let i = 0; i < 120; i++) {
  room.step(1 / 60);
  if (i % 20 == 19)
    console.log(
      ((i + 1) / 60).toFixed(2) + ' s  height',
      ball.x[2].toFixed(2),
      ' speed',
      Math.hypot(...ball.v).toFixed(2)
    );
}
