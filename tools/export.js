// Writes the motion of a scene as JSON, for drawing it with other software.
//   node tools/export.js SCENE SECONDS FRAMES_PER_SECOND > file.json
// Without arguments it lists the scenes. A frame holds
//   portals: centre c, axes Q (3x3 matrix, row by row; the third column is the normal), velocity V, angular velocity O
//   balls:   id, position x, velocity v, radius r, colour number hue
//   rods:    ids of the two balls at its ends
// Lengths are in units of the portal radius, times in seconds. The z axis points up.
const { mk, LIB } = require('../src/load.js'),
  [id, seconds = 5, fps = 60] = process.argv.slice(2),
  scene = LIB.find(s => s.id == id);
if (!scene) {
  for (const s of LIB) console.log(s.id.padEnd(10), s.name + '. ' + s.say);
  process.exit(id ? 1 : 0);
}
const room = mk(),
  round = v => v.map(q => +q.toFixed(5)),
  frames = [];
room.clear();
scene.set(room);
room.begin();
let time = 0; // the simulation always takes steps of 1/60 s
for (let i = 0; i < seconds * fps; i++) {
  while (time + 1e-9 < i / fps) {
    room.step(1 / 60);
    time += 1 / 60;
  }
  frames.push({
    t: +(i / fps).toFixed(4),
    portals: room.mouths.map(g => ({ c: round(g.c), Q: round(g.Q), V: round(g.V), O: round(g.O) })),
    balls: room.balls.filter(b => !b.gone).map(b => ({ id: b.id, x: round(b.x), v: round(b.v), r: b.r, hue: b.hue })),
    rods: room.links.filter(l => l.show && !l.a.gone).map(l => [l.a.id, l.b.id])
  });
}
process.stdout.write(JSON.stringify({ scene: id, fps: +fps, room: room.ROOM, gravity: room.G, frames }));
