"""Packs the shapes of the sheet, the paths of the cubes and the height into src/sheet.json."""
import base64
import json
import pathlib
import subprocess
import numpy as np
from shapes import *

HERE = pathlib.Path(__file__).parent
glued, cut = weld(True), weld(False)
frames, it = {}, iter(open('/tmp/sheet_out.txt'))
for line in it:
    kind, val = line.split()
    ids = cut if kind == 'glue' and float(val) > 0 else glued
    p = np.array([[float(v) for v in next(it).split()] for _ in range(ids.max() + 1)])[ids]
    # one frame for all shapes: the line between the ends upright, its middle at the origin
    e = [at(0, M, lo), at(2, 0, lo), at(0, M, hi), at(2, 0, hi)]
    p -= p[e].mean(0)
    u = p[e[2]] + p[e[3]] - p[e[0]] - p[e[1]]
    t = np.arctan2(u[2], u[1])
    y, z = p[:, 1].copy(), p[:, 2].copy()
    p[:, 1], p[:, 2] = y * np.cos(t) + z * np.sin(t), z * np.cos(t) - y * np.sin(t)
    frames[(kind, round(float(val), 3))] = p
flat = np.concatenate([room().reshape(-1, 2), np.zeros((NV, 1))], 1)
get = lambda k, v: flat if k == 'glue' and v > 0.999 else frames[(k, round(float(v), 3))]
glue = [get('glue', g) for g in np.linspace(1, 0, 11)]
move = [get('move', d) for d in np.linspace(D0, D1, 6)[1:]]

script = """
const { run } = require('%s/paths.js'), F = require('%s/../src/field.js')(9, 11, 22), { turn } = require('%s/../src/field.js');
const net = JSON.parse(require('fs').readFileSync(0)), P = Math.PI, Z = [0, 0, 0], Q = turn([0, 1, 0], P / 2);
const m = x => ({ c: [x, 0, 0], Q, V: Z, O: Z, a: Z, dO: Z }), S = F.now([m(-1.875), m(1.875)], [-1, 0, 0], 0);
console.log(JSON.stringify({
  // the height at rest, less the ordinary height x
  h: net.map(([x, y]) => +F.field(S, [x, 0, y]).pot.toFixed(4)),
  // thrown in from outside the picture, and gone before the next one comes
  slide: run({ c: t => 2.5 + 0.625 * Math.sin(P / 2 * (t + 0.5)), a: () => 0, T: 12.1, x0: [6.1, 0], v0: [-0.8, 0] })
}));""" % (HERE, HERE, HERE)
net = room()
for p, i, x in ((0, M, -1), (1, 0, 1), (1, M, -1), (2, 0, 1)):
    net[p, i, :, 0] += 1e-4 * x                 # the two sides of a door
r = subprocess.run(['node', '-e', script], input=json.dumps(net.reshape(-1, 2).tolist()), capture_output=True, text=True)
assert not r.stderr, r.stderr
r = json.loads(r.stdout)
pack = lambda a, k: base64.b64encode(np.round(np.clip(np.array(a) * k, -32767, 32767)).astype('<i2').tobytes()).decode()
out = dict(M=M, NY=NY, H=HALF, D0=D0, D1=D1, EDGE=EDGE, lo=lo, hi=hi, pos=pack(glue + move, 4000), h=pack(r['h'], 4000),
           slide=r['slide'])
(HERE.parent / 'src' / 'sheet.json').write_text(json.dumps(out))
print('sheet.json', (HERE.parent / 'src' / 'sheet.json').stat().st_size, 'bytes')
