"""Compares the picture with the true shape of a ball or a cube at a portal.

The true surface is found without the code of the page. We walk from the centre of the ball in 60,000 directions, straight
and through the doors, for the length of its radius. For a cube we do the same from its rods. Then we follow the line of sight
of many pixels in small steps and note where it first comes to one of these points. The picture has to show the ball there and
nowhere else.

The second part does the same for the smoke of a ball flying through a moving portal: no pixel may be lit where the line of
sight stays away from all smoke.

    python3 check/seen.py [number of rooms] [seed]
"""
import pathlib
import sys

import numpy as np
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'src') if len(sys.argv) < 4 else sys.argv[3])
from see import page  # noqa: E402

N = int(sys.argv[1]) if len(sys.argv) > 1 else 12
rng = np.random.default_rng(int(sys.argv[2]) if len(sys.argv) > 2 else 1)


def turn():
    q = rng.normal(size=4)
    w, x, y, z = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def walk(M, kap, x, d, length):
    """Walks from the points x in the directions d. Finds doors by bisection on the side of the surface."""
    x, d, left = x.copy(), d.copy(), np.broadcast_to(length, len(x)).astype(float).copy()
    path = np.full((len(x), 4), -1)
    last = np.full(len(x), -1)
    for leg in range(4):
        best, via = left.copy(), np.full(len(x), -1)
        for k, (c, Q) in enumerate(M):
            p, e = (x - c) @ Q, d @ Q
            f = lambda t: p[:, 2] + t * e[:, 2] - kap * (((p + t[:, None] * e) ** 2).sum(1) - 1)
            n = max(4, int(np.ceil(left.max() / 0.03)))
            t0 = np.where(last == k, 1e-6, 0.0)
            for i in range(n):
                a, b = t0 + (left - t0) * i / n, t0 + (left - t0) * (i + 1) / n
                fa, fb = f(a), f(b)
                hit = (fa * fb < 0) & (a < best)
                if not hit.any():
                    continue
                for _ in range(26):
                    m = (a + b) / 2
                    s = f(m) * fa > 0
                    a, b = np.where(s, m, a), np.where(s, b, m)
                inside = ((p + a[:, None] * e) ** 2).sum(1) < 1
                hit &= inside & (a < best) & ~((last == k) & (a < 1e-4))
                best, via = np.where(hit, a, best), np.where(hit, k, via)
        go = via >= 0
        if not go.any():
            break
        for k in (0, 1):
            s = via == k
            (c, Q), (c2, Q2) = M[k], M[1 - k]
            y = x[s] + best[s, None] * d[s]
            x[s], d[s] = (y - c) @ Q @ Q2.T + c2, d[s] @ Q @ Q2.T
            left[s] -= best[s]
            last[s] = 1 - k
        path[go, leg] = via[go]
        x[~go] += left[~go, None] * d[~go]
        left[~go] = 0
        last[~go] = -1
    return x + left[:, None] * d, d, path


READ = """([X, Y]) => {
  const g = document.querySelector('canvas').getContext('webgl2');
  g.activeTexture(g.TEXTURE1);
  const t = g.getParameter(g.TEXTURE_BINDING_2D), f = g.createFramebuffer();
  g.bindFramebuffer(g.FRAMEBUFFER, f);
  g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
  const W = g.drawingBufferWidth, H = g.drawingBufferHeight, a = new Uint32Array(W * H);
  g.readPixels(0, 0, W, H, g.RED_INTEGER, g.UNSIGNED_INT, a);
  g.bindFramebuffer(g.FRAMEBUFFER, null);
  return [W, H, Array.from(new Float32Array(a.buffer), v => Math.min(v, 99))];
}"""
LOOK = """cam => {
  Object.assign(__z.view.cam, cam);
  const g = document.querySelector('canvas').getContext('webgl2'), W = g.drawingBufferWidth, H = g.drawingBufferHeight;
  return [W, H, ...[0, 1].map(on => {
    __z.view.trail = on;
    __z.view.render(0.02);
    const a = new Uint8Array(4 * W * H);
    g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, a);
    return Array.from(a);
  })];
}"""


def camera(t, near, far):
    at = rng.normal(size=3)
    at = t + at / np.linalg.norm(at) * rng.uniform(near, far)
    f = (t - at) / np.linalg.norm(t - at)
    R = np.cross(f, [0.1, 0.2, 1])
    R /= np.linalg.norm(R)
    return at, f, R, np.cross(R, f)


bad = pixels = 0
with page(w=360, h=300, scale=1, touch=False) as tab:
    js = tab.evaluate
    js("__z.time.paused = true; __z.load('empty'); __z.view.arrows = 0; __z.view.trail = 0; __z.scale = 1")
    js("for (let i = 0; i < 40; i++) __z.view.render(0.1)")  # the picture slides to its final place on the screen
    for n in range(N):
        cube, kap = n % 3 == 2, [0, 0, -0.35][n % 4 % 3] if n % 4 == 3 else 0
        r = 0.05 if cube else 0.2
        r1 = r - 0.008  # the points found on the way are up to 0.011 outside of this
        d = rng.normal(size=3)
        d *= rng.uniform(1.2, 1.7) / np.linalg.norm(d)
        M = [(-d, turn()), (d, turn())]
        a, s = rng.uniform(0, 2 * np.pi), rng.uniform(0, 1.05) ** 0.5
        y = np.array([s * np.cos(a), s * np.sin(a), rng.uniform(-1, 1) * (0.35 if cube else 0.24)])
        y[2] += kap * (y[:2] @ y[:2] - 1) if kap else 0
        c = M[0][1] @ y + M[0][0]
        u = rng.normal(size=(60000, 3))
        u /= np.linalg.norm(u, axis=1)[:, None]
        if cube:
            Q = turn()
            corners = np.array([[i, j, k] for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]) * 0.24 @ Q.T
            l = np.linalg.norm(corners, axis=1)
            beads, _, words = walk(M, kap, np.repeat(c[None], 8, 0), corners / l[:, None], l)
            words = [[int(k) for k in w if k >= 0] for w in words]
            S, rods, clear = [], [], True
            for i in range(8):
                S.append(walk(M, kap, np.repeat(beads[i][None], 6000, 0), u[:6000], r1)[0])
                for j in range(i):
                    e = corners[j] - corners[i]
                    if abs(np.linalg.norm(e) - 0.48) > 1e-6:
                        continue
                    # the way from bead i back to the centre and on to bead j
                    w = [k ^ 1 for k in words[i][::-1]] + words[j]
                    o = []
                    for k in w:
                        o.pop() if o and o[-1] == k ^ 1 else o.append(k)
                    rods.append([i, j, o])
                    for k in words[i]:
                        e = e @ M[k][1] @ M[1 - k][1].T
                    if np.linalg.norm(walk(M, kap, beads[i][None], e[None] / 0.48, np.array([0.48]))[0][0] - beads[j]) > 1e-3:
                        clear = False  # a rod going through the ring itself
                    h = rng.uniform(0, 1, 6000)
                    x, dirs, _ = walk(M, kap, np.repeat(beads[i][None], 6000, 0), np.repeat(e[None] / 0.48, 6000, 0), h * 0.48)
                    g = np.cross(dirs, u[:6000])
                    g /= np.linalg.norm(g, axis=1)[:, None]
                    S.append(walk(M, kap, x, g, r1)[0])
            S = np.concatenate(S)
            if not clear:
                continue
        else:
            beads, rods = c[None], []
            S = walk(M, kap, np.repeat(c[None], len(u), 0), u, r1)[0]
        # the camera looks at one of the mouths
        t = M[n % 2][0] if n % 5 else c
        at, f, R, U = camera(t, 2, 4)
        tune = """([M, kap, beads, rods, r, cam, show]) => {
          const W = __z.W, v = __z.view.cam;
          W.mouths.forEach((m, k) => Object.assign(m, { c: M[k][0], Q: M[k][1] }));
          W.cut = Math.atan(2 * kap);
          W.balls.length = W.links.length = 0;
          if (show) {
            const B = beads.map(x => W.ball(x, [0, 0, 0], 0, { r, size: 1 }));
            for (const b of B) b.size = 1;
            for (const [i, j, w] of rods) W.link(B[i], B[j], 0.48, { w, r });
          }
          Object.assign(v, cam);
          __z.view.render(0.02);
        }"""
        cam = dict(at=at.tolist(), f=f.tolist(), R=R.tolist(), U=U.tolist())
        arg = lambda show: [[[c.tolist(), Q.flatten().tolist()] for c, Q in M], kap, beads.tolist(), rods, r, cam, show]
        js(tune, arg(False))
        w, h, D0 = js(READ, [0, 0])
        js(tune, arg(True))
        D = np.array(js(READ, [0, 0])[2]).reshape(h, w)
        D0 = np.array(D0).reshape(h, w)
        foc, mid = js('[__z.view.foc(), __z.view.middle()]')
        drawn = D < D0 - 1e-3
        # pixels with the ball, their neighbours, and some others
        near = np.zeros_like(drawn)
        for i in range(-3, 4):
            for j in range(-3, 4):
                near |= np.roll(np.roll(drawn, i, 0), j, 1)
        pick = near & (rng.random(near.shape) < min(1, 4000 / max(1, near.sum()))) | (rng.random(near.shape) < 0.02)
        J, I = np.nonzero(pick)
        v = np.stack([(I + 0.5 - mid[0]) / foc, (J + 0.5 - (h - mid[1])) / foc, np.ones(len(I))], 1) @ np.stack([R, U, f])
        v /= np.linalg.norm(v, axis=1)[:, None]
        # A point right behind a door is close to points in front of it without being near them. So the points next to the doors
        # count when we ask whether a drawn point is there, and are left out when we ask whether one is missing.
        off = np.ones(len(S), bool)
        for m, Q in M:
            q = (S - m) @ Q
            off &= (abs(q[:, 2] - kap * ((q ** 2).sum(1) - 1)) > 0.015) | ((q ** 2).sum(1) > 1.05)
        trees, step = [cKDTree(S[off]), cKDTree(S)], 0.008
        true, any_ = np.full((2, len(I)), 99.0)
        end = np.minimum(D0[J, I], 12)
        # follow the lines of sight in small steps, counting from the start, in legs between the doors
        x, dirs, run = np.repeat(at[None], len(I), 0), v, np.zeros(len(I))
        alive = np.arange(len(I))
        for i in range(int(12 / 0.25)):
            alive = alive[(run[alive] < end[alive]) & (true[alive] > 98)]
            if not len(alive):
                break
            fine = np.arange(0, 0.25, step)
            close = trees[1].query(x[alive], distance_upper_bound=0.4)[0] < 0.4
            # a door may lead to the ball from afar
            for m in M:
                close |= np.linalg.norm(x[alive] - m[0], axis=1) < 1.3
            near2 = alive[close]
            if len(near2):
                P = walk(M, kap, np.repeat(x[near2], len(fine), 0), np.repeat(dirs[near2], len(fine), 0), np.tile(fine, len(near2)))[0]
                for tree, found in zip(trees, (true, any_)):
                    hit = (tree.query(P, distance_upper_bound=0.011)[0] < 0.011).reshape(len(near2), -1)
                    now = run[near2] + fine[hit.argmax(1)]
                    found[near2] = np.where(hit.any(1), np.minimum(now, found[near2]), found[near2])
            x[alive], dirs[alive], _ = walk(M, kap, x[alive], dirs[alive], 0.25)
            run[alive] += 0.25
        got, has = np.where(drawn[J, I], D[J, I], 99), true < end - 0.03
        # Next to an outline both answers are right. The points are found up to 0.011 away, which is more pixels close by.
        edge = np.zeros_like(drawn)
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                edge |= abs(np.roll(np.roll(D, i, 0), j, 1) - D) > 0.04
        right = np.minimum(abs(got - true), abs(got - any_)) < 0.05
        ok = (distance_transform_edt(~edge)[J, I] < 1 + 0.011 * foc / np.minimum(got, true)) | ((got > 98) & ~has) | ((got < 98) & right)
        extra, missing = ((got < 98) & ~ok).sum(), ((got > 98) & ~ok).sum()
        bad += (~ok).sum()
        pixels += len(I)
        print(f"{n + 1:3} {'cube' if cube else 'ball'} {'dome' if kap else 'flat'}  pixels {len(I)}, with the body {int((got < 98).sum())}, "
              f"wrong {int((~ok).sum())}: drawn but not there {int(extra)}, there but not drawn {int(missing)}", flush=True)
    print(f'{pixels} pixels, {bad} wrong')
    pixels, bad, wrong_body = 0, 0, bad
    for n in range(N):
        d = rng.normal(size=3)
        d *= rng.uniform(1.2, 1.7) / np.linalg.norm(d)
        k = n % 2
        spin = rng.uniform(-3, 3, 3) * (n % 4 > 0)
        M = js("""([M, k, spin, x, v, T]) => {
          __z.load('empty');
          __z.time.paused = false;
          const W = __z.W;
          W.G = [0, 0, 0];
          W.balls.length = 0;
          M.forEach(([c, Q], i) => W.setMouth(i, c, Q));
          W.move(k, { wheel: spin[0], tumble: spin[1], turn: spin[2] });
          W.begin && W.begin();
          const m = W.mouths[0], to = Field.lab(m, x), from = Field.add(to, v, -0.35);
          const b = W.ball(from, v, 0, { r: 0.16, tail: 0.9 });
          b.size = 1;
          __z.run(T);
          b.size = 1;
          return [W.mouths.map(m => [m.c, Array.from(m.Q)]), [...b.trail, { x: b.x, w: b.pend }].map(p => [p.x, p.w]), W.cut];
        }""", [[[(-d).tolist(), turn().flatten().tolist()], [d.tolist(), turn().flatten().tolist()]], k, spin.tolist(),
                [*rng.uniform(-0.55, 0.55, 2).tolist(), 0], (rng.normal(size=3) * 1.6).tolist(), rng.uniform(0.3, 0.9)])
        M, marks, cut = [(np.array(c), np.array(Q).reshape(3, 3)) for c, Q in M[0]], M[1], M[2]
        kap = np.tan(cut) / 2
        S, bent = [], 0
        for (x, _), (y, w) in zip(marks, marks[1:]):
            x, y = np.array(x), np.array(y)
            for j in w[::-1]:
                y = (y - M[1 - j][0]) @ M[1 - j][1] @ M[j][1].T + M[j][0]
            m = 4000
            straight = walk(M, kap, x[None], (y - x)[None] / max(np.linalg.norm(y - x), 1e-9), np.linalg.norm(y - x))[0][0]
            if np.linalg.norm(straight - np.array(next(b for b, c in marks if c is w))) > 1e-3:
                bent += 1  # the smoke bends around the ring here, and this test only knows straight pieces
            c, _, _ = walk(M, kap, np.repeat(x[None], m, 0), np.repeat((y - x)[None] / max(np.linalg.norm(y - x), 1e-9), m, 0), rng.uniform(0, 1, m) * np.linalg.norm(y - x))
            u = rng.normal(size=(m, 3))
            u /= np.linalg.norm(u, axis=1)[:, None]
            S.append(walk(M, kap, c, u, 0.26 * rng.uniform(0, 1, m) ** (1 / 3))[0])
        tree = cKDTree(np.concatenate(S))
        at, f, R, U = camera(M[n % 2][0], 1.5, 3.5)
        w, h, off, on = js(LOOK, dict(at=at.tolist(), f=f.tolist(), R=R.tolist(), U=U.tolist()))
        foc, mid = js('[__z.view.foc(), __z.view.middle()]')
        diff = abs(np.array(on) - np.array(off)).reshape(h, w, 4)[:, :, :3].max(2)
        J, I = np.nonzero(diff > 3)
        lit = len(I)
        if lit > 2500:
            s = rng.choice(lit, 2500, replace=False)
            J, I = J[s], I[s]
        v = np.stack([(I + 0.5 - mid[0]) / foc, (J + 0.5 - (h - mid[1])) / foc, np.ones(len(I))], 1) @ np.stack([R, U, f])
        v /= np.linalg.norm(v, axis=1)[:, None]
        x, dirs, best = np.repeat(at[None], len(I), 0), v, np.full(len(I), 9.0)
        for i in range(400):
            go = best > 0.035
            if not go.any():
                break
            best[go] = np.minimum(best[go], tree.query(x[go])[0])
            x, dirs, _ = walk(M, kap, x, dirs, 0.03)
        wrong = int((best > 0.035).sum())
        bad += 0 if bent else wrong
        pixels += len(I)
        print(f'{n + 1:3} smoke, marks {len(marks)}, lit pixels {lit}, checked {len(I)}, lit without smoke {wrong}' + (', bent around the ring' if bent else '') +
              f' (brightest {int(diff[J, I][best > 0.035].max()) if wrong else 0} of 255)', flush=True)
    print(f'{pixels} lit pixels, {bad} without smoke')
sys.exit(bool(bad or wrong_body))
