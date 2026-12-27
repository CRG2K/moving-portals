// Orange rests, starts to spin and keeps spinning. Writes a frame every 1/30 s: ten seconds a turn, the first second and a
// half at rest, four seconds to reach the full speed.
const fs = require('fs'), M = JSON.parse(fs.readFileSync('mesh.json')), Sim = require('./sim.js');
const [, , file = '/tmp/film.bin', STEPS = 200, damp = 0.999, TURNS = 4, rub = 5] = process.argv, s = Sim(M, { damp: +damp, rub: +rub }), W = 2 * Math.PI / 10, REST = 1.5, UP = 4;
const angle = t => { const q = Math.min(1, Math.max(0, (t - REST) / UP)), r = Math.max(0, t - REST - UP); return W * (UP * (q * q * q - q ** 4 / 2) + r); }; // the speed is W (3 q q - 2 q q q)
for (let i = 0; i < 60000; i++) s.step();
if (!isFinite(s.p[0])) throw 'unstable';
const out = [], fr = Math.round(30 * (REST + UP + 10 * TURNS + 1)), n = +STEPS;
for (let f = 0; f <= fr; f++) { out.push(Buffer.from(Float32Array.from(s.p).buffer)); for (let i = 0; i < n; i++) { if (i % 2 == 0) s.setAngle(angle((f + (i + 1) / n) / 30)); s.step(); } }
fs.writeFileSync(file, Buffer.concat(out)); console.log(file, fr + 1, 'frames', s.n, 'places'); const m = s.measure(); console.log('stretch', m.stretch, m.most);
