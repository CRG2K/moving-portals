"""Builds the glued sheet: a flat slice of the room through both portals, with radius 1. The slice has three patches: left
of the blue portal, between the portals, right of the orange one. relax.c finds the shape for every frame."""
import sys
import numpy as np

H, HALF, D0, D1 = 1 / 6, 3.0, 3.75, 5.0      # size of a cell, half the height, distances of the portals
EDGE = D0 / 2 + 3.75                         # the sheet ends here on both sides
M, NY = 22, round(2 * HALF / H)              # columns of a patch, rows
R0, R1 = 1.03, 1.86                           # the net turns with a portal inside R0 and stands still outside R1
FRAMES = [('glue', g) for g in np.linspace(1, 0, 11)] + [('move', d) for d in np.linspace(D0, D1, 6)[1:]]
ys = -HALF + H * np.arange(NY + 1)


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def room(D=D0, a=0.0):
    """Places of the net in the room: array (3 patches, M + 1 columns, NY + 1 rows, 2). Blue turns by -a, orange by a."""
    cols = [np.linspace(-EDGE, -D / 2, M + 1), np.linspace(-D / 2, D / 2, M + 1), np.linspace(D / 2, EDGE, M + 1)]
    P = np.stack([np.stack(np.meshgrid(c, ys, indexing='ij'), -1) for c in cols])
    for cx, s in ((-D / 2, -a), (D / 2, a)):
        q = P - [cx, 0]
        r = np.linalg.norm(q, axis=-1)
        t = s * (1 - smooth((r - R0) / (R1 - R0)))
        P = np.stack([cx + q[..., 0] * np.cos(t) - q[..., 1] * np.sin(t), q[..., 0] * np.sin(t) + q[..., 1] * np.cos(t)], -1)
    return P


NV = 3 * (M + 1) * (NY + 1)
at = lambda p, i, j: (p * (M + 1) + i) * (NY + 1) + j
lo, hi = round((HALF - 1) / H), round((HALF + 1) / H)   # rows of the two ends


def weld(glued):
    """Which net points are the same place."""
    f = np.arange(NV)

    def root(a):
        while f[a] != a:
            a = f[a]
        return a

    def join(a, b):
        a, b = root(a), root(b)
        f[max(a, b)] = min(a, b)

    for j in range(NY + 1):
        if j <= lo or j >= hi:
            join(at(0, M, j), at(1, 0, j))
            join(at(1, M, j), at(2, 0, j))
        if glued and lo <= j <= hi:
            join(at(0, M, j), at(2, 0, j))
            join(at(1, 0, j), at(1, M, j))
    r = np.array([root(a) for a in range(NV)])
    _, ids = np.unique(r, return_inverse=True)
    return ids


tris = []
for p in range(3):
    for i in range(M):
        for j in range(NY):
            a, b, c, d = at(p, i, j), at(p, i + 1, j), at(p, i + 1, j + 1), at(p, i, j + 1)
            tris += [(a, b, c), (a, c, d)] if (i < M / 2) == (j < NY / 2) else [(a, b, d), (b, c, d)]
tris = np.array(tris)


def problem(ids, P):
    cross = [q for p in range(3) for i in range(M) for j in range(NY) for q in ((at(p, i, j), at(p, i + 1, j + 1)), (at(p, i + 1, j), at(p, i, j + 1)))]
    return weights(ids, P.reshape(-1, 2), tris, cross)


def weights(ids, P, tris, cross):
    """Rest lengths of the edges and bending weights of the pairs of triangles."""
    E, W = {}, {}
    for t in tris:
        for k in range(3):
            a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]
            e = P[b] - P[a]
            cot = lambda u, v: (u @ v) / abs(u[0] * v[1] - u[1] * v[0])
            ar = abs(e[0] * (P[c] - P[a])[1] - e[1] * (P[c] - P[a])[0]) / 2
            A, B = ids[a], ids[b]
            ca, cb = cot(e, P[c] - P[a]), cot(-e, P[c] - P[b])
            if A > B:
                A, B, ca, cb = B, A, cb, ca
            E[(A, B)] = np.linalg.norm(e)
            W.setdefault((A, B), []).append((ids[c], ca, cb, ar))
    # the second diagonal of each cell keeps it from shearing
    for a, b in cross:
        A, B = sorted((ids[a], ids[b]))
        E.setdefault((A, B), np.linalg.norm(P[a] - P[b]))
    out = []
    for (A, B), w in W.items():
        if len(w) == 2:
            (c, a1, b1, s1), (d, a2, b2, s2) = w
            out.append((A, B, c, d, b1 + b2, a1 + a2, -a1 - b1, -a2 - b2, 3 / (s1 + s2)))
    return E, out


def mirror(ids, x):
    """For every place the place mirrored left to right (x) or top to bottom."""
    m = np.zeros(ids.max() + 1, int)
    for p in range(3):
        for i in range(M + 1):
            for j in range(NY + 1):
                m[ids[at(p, i, j)]] = ids[at(2 - p, M - i, j)] if x else ids[at(p, i, NY - j)]
    return m


def start():
    """The glued start: flat outside, a round tube behind it, opening like an omega above and below the portals."""
    out = np.zeros((NV, 3))
    t = np.linspace(-EDGE, EDGE, 6001)
    dt = t[1] - t[0]
    for j, y in enumerate(ys):
        b = np.clip((abs(y) - 1) / (HALF - 1), 0, 1)
        A = np.pi * (1 - 0.6 * b**0.7)
        a = np.where(abs(t) < D0 / 2, A * 2 * t / D0, 0.0)
        w = 0.06 + 0.35 * b
        k = np.exp(-0.5 * (np.arange(-500, 501) * dt / w) ** 2)
        a = np.convolve(np.pad(a, 500, mode='edge'), k / k.sum(), 'valid')
        cx, cz = np.cumsum(np.cos(a)) * dt, np.cumsum(np.sin(a)) * dt
        cx -= cx[3000]
        q = np.argmin(abs(t + D0 / 2))
        cz -= cz[q]
        for p in range(3):
            x = [np.linspace(-EDGE, -D0 / 2, M + 1), np.linspace(-D0 / 2, D0 / 2, M + 1), np.linspace(D0 / 2, EDGE, M + 1)][p]
            if abs(y) > 1 + 1e-9:
                X, Z = np.interp(x, t, cx), np.interp(x, t, cz)
            elif p == 1:
                f, r = (x / D0 + 0.5) * 2 * np.pi, D0 / 2 / np.pi
                X, Z = -r * np.sin(f), -0.1 * (abs(y) < 0.99) - r * (1 - np.cos(f))
            else:
                X, Z = x + (D0 / 2 if p == 0 else -D0 / 2), 0 * x
            for i in range(M + 1):
                out[at(p, i, j)] = X[i], y, Z[i]
    return out


if __name__ == '__main__':
    glued, cut = weld(True), weld(False)
    first = start()
    with open('/tmp/sheet_in.txt', 'w') as f:
        for name, ids in (('glued', glued), ('cut', cut)):
            n = ids.max() + 1
            pos = np.zeros((n, 3))
            cnt = np.bincount(ids)
            for k in range(3):
                pos[:, k] = np.bincount(ids, first[:, k]) / cnt
            mx, my = mirror(ids, True), mirror(ids, False)
            pull = np.zeros(n)
            for j in range(NY + 1):
                pull[ids[at(0, 0, j)]] = -1
                pull[ids[at(2, M, j)]] = 1
            fr = [k for k in FRAMES if (k[0] == 'glue' and 0 < k[1] < 1) == (name == 'cut')]
            fr = [k for k in fr if not (k[0] == 'glue' and k[1] == 1)]
            if name == 'cut':
                fr = fr[::-1]                      # opened step by step, starting from the glued shape
            pairs = [(ids[at(0, M, j)], ids[at(2, 0, j)]) for j in range(lo, hi + 1)] + [
                (ids[at(1, 0, j)], ids[at(1, M, j)]) for j in range(lo + 1, hi)
            ]
            f.write(f'{name} {n} {len(fr)} {len(pairs) if name == "cut" else 0}\n')
            for v in range(n):
                f.write('%.6f %.6f %.6f %d %d %d\n' % (*pos[v], mx[v], my[v], pull[v]))
            if name == 'cut':
                for a, b in pairs:
                    f.write(f'{a} {b}\n')
            for kind, val in fr:
                P = room(val if kind == 'move' else D0, val if kind == 'turn' else 0.0)
                E, W = problem(ids, P)
                f.write(f'{kind} {val:.6f} {len(E)} {len(W)} {0 if kind == "turn" else 1}\n')
                for (a, b), l in E.items():
                    f.write(f'{a} {b} {l:.6f}\n')
                for w in W:
                    f.write('%d %d %d %d %.6f %.6f %.6f %.6f %.6f\n' % w)
    print('net points', NV, 'places', glued.max() + 1, cut.max() + 1, 'frames', len(FRAMES))
