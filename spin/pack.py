"""Packs the simulated sheet of the spinning portal (/tmp/film.bin from film.js) into src/turning.json: a mean shape and the
largest parts of the motion, the first ones with 16 bits a number and the others with 8, and a share of every part for every
1/30 s."""
import base64, json, pathlib, subprocess, sys
import numpy as np
HERE = pathlib.Path(__file__).parent
FROM, TO, R, FINE = 240, 840, 50, 15                # after two turns the film goes on from FROM
M = json.load(open(HERE / 'mesh.json')); n = max(M['ids']) + 1
F = np.fromfile('/tmp/film.bin', '<f4').reshape(-1, n, 3)[:TO + 3].astype(float)
print('after two turns the shape is back to %.4f' % np.linalg.norm(F[TO] - F[FROM], axis=1).max())
w = np.clip((np.arange(TO + 3) - (TO - 40)) / 40, 0, 1); w = w * w * (3 - 2 * w)   # the last 1.3 s close this gap
for i in range(TO - 40, TO + 3): F[i] = (1 - w[i]) * F[i] + w[i] * F[i - (TO - FROM)]
Q = F.reshape(len(F), -1); mean = Q.mean(0)
U, s, V = np.linalg.svd(Q - mean, full_matrices=False)
B = np.vstack([mean, V[:R]]); size = np.abs(B).max(1) / np.where(np.arange(R + 1) < FINE, 32767, 127); K = np.round(B / size[:, None])
share = U[:, :R] * s[:R]; unit = np.abs(share).max(0) / 32767; share = np.round(share / unit); size[1:] *= unit
back = size[0] * K[0] + (share * size[1:]) @ K[1:]
e = np.linalg.norm((back - Q).reshape(len(Q), -1, 3), axis=2); print('stored with an error of %.4f, at most %.4f, in a sheet %.1f wide' % (np.sqrt((e ** 2).mean()), e.max(), 2 * M['EDGE']))
js = """const { run } = require('%s/../sheet/paths.js'), { angle } = require('%s/search.js');
const go = (from, y) => ({ from, path: run({ c: () => 1.875, a: t => angle(t + from), T: 15, x0: [6.1, y], v0: [-1.1, 0] }) });
console.log(JSON.stringify([go(9.4, .3), go(13, .8)]));""" % (HERE, HERE)
cubes = json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True).stdout)
for c in cubes:
    k = next(i for i, p in enumerate(c['path']) if i > 20 and (abs(p[0]) > 6.4 or abs(p[1]) > 3.8)); c['path'] = c['path'][:k + 3]; print('cube from', c['from'], 'to', round(c['from'] + k / 30, 1), 'passages', c['path'][-1][3])
P = np.array(M['P']); b = lambda a, t: base64.b64encode(np.asarray(a).astype(t).tobytes()).decode()
out = dict(n=n, N=M['N'], nr=M['nr'], parts=R, sizes=size.tolist(), own=''.join(map(str, M['own'])), places=b(P, '<f4'), ids=b(M['ids'], '<u2'), tri=b(M['T'], '<u2'), share=b(share, '<i2'), fine=b(K[:FINE], '<i2'), rough=b(K[FINE:], 'i1'), cubes=cubes)
(HERE.parent / 'src' / 'turning.json').write_text(json.dumps(out)); print('turning.json', (HERE.parent / 'src' / 'turning.json').stat().st_size, 'bytes')
