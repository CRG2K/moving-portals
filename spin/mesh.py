"""The whole slice as a net of triangles in which the orange portal can turn. A disc around the orange portal belongs to the
portal and turns with it, the rest belongs to the room. Between them lies one ring of triangles that is joined anew as the disc
turns, so the net always is the flat slice with the portal at its present angle. The doors are glued crosswise."""
import json, pathlib, sys
import numpy as np
from scipy.spatial import Delaunay
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'sheet'))
import shapes as S

HX, H, C, RHO, N = 3.75 / 22, 1 / 6, 1.875, 1.5, 60
RB = RHO + 0.16
circle = lambda r: np.stack([r * np.cos(2 * np.pi * np.arange(N) / N), r * np.sin(2 * np.pi * np.arange(N) / N)], 1)
xs, ys = -S.EDGE + HX * np.arange(67), S.ys
G = np.stack(np.meshgrid(xs, ys, indexing='ij'), -1).reshape(-1, 2)
room = np.vstack([circle(RB) + [C, 0], G[np.hypot(G[:, 0] - C, G[:, 1]) > RB + 0.09]])
g = H * np.arange(-9, 10)
D = np.stack(np.meshgrid(g, g, indexing='ij'), -1).reshape(-1, 2)
disc = np.vstack([circle(RHO), D[np.hypot(*D.T) < RHO - 0.09]])
Tr = Delaunay(room).simplices
Tr = Tr[np.hypot(room[Tr].mean(1)[:, 0] - C, room[Tr].mean(1)[:, 1]) > RB - 0.01]
Td = Delaunay(disc).simplices
nr = len(room)
P = np.vstack([room, disc])
T = np.vstack([Tr, Td + nr])
own = np.r_[np.zeros(nr, int), np.ones(len(disc), int)]
# cut both doors: every point of a door gets a second copy for the triangles on its right
door = [[i for i in range(len(P)) if own[i] == k and abs(P[i, 0] - (0 if k else -C)) < 1e-9 and abs(P[i, 1]) < 1 + 1e-9] for k in (0, 1)]
copy, Q, O = {}, [*P], [*own]
for k in (0, 1):
    for i in door[k]:
        if abs(P[i, 1]) < 1 - 1e-9:
            copy[i] = len(Q); Q.append(P[i]); O.append(k)
mid = P[T].mean(1)
for a, t in enumerate(T):
    if mid[a, 0] > (0 if own[t[0]] else -C):
        T[a] = [copy.get(i, i) for i in t]
P, own = np.array(Q), np.array(O)
# glue: blue's left side is orange's right side and the other way round
f = np.arange(len(P)); by = {k: {round(P[i, 1], 6): i for i in door[k]} for k in (0, 1)}
assert by[0].keys() == by[1].keys() and len(by[0]) == 13
for y, a in by[0].items():
    b = by[1][y]
    if a in copy: f[copy[b]] = a; f[b] = copy[a]
    else: f[b] = a
_, ids = np.unique(f, return_inverse=True)
# the start is the shape of "Gluing", read at the same places
out = open('/tmp/sheet_out.txt').read().split('\n'); k = out.index('glue 0.000000'); w = S.weld(True)
Z = np.array([[float(v) for v in l.split()] for l in out[k + 1:k + 2 + w.max()]])[w]
X = np.zeros((ids.max() + 1, 3))
right = np.zeros(len(P), bool); right[list(copy.values())] = True
for i, (x, y) in enumerate(P):
    x0 = x + (C if own[i] else 0)
    p = 0 if x0 < -C - 1e-9 else 2 if x0 > C + 1e-9 else 1
    if abs(x0 + C) < 1e-9: p = 1 if right[i] else 0
    if abs(x0 - C) < 1e-9: p = 2 if right[i] else 1
    lo = [-S.EDGE, -C, C][p]
    u, v = np.clip((x0 - lo) / HX, 0, 22 - 1e-9), np.clip((y + S.HALF) / H, 0, S.NY - 1e-9)
    a, b = int(u), int(v); u -= a; v -= b; q = lambda i, j: Z[S.at(p, i, j)]
    X[ids[i]] = (1-u)*(1-v)*q(a,b) + u*(1-v)*q(a+1,b) + (1-u)*v*q(a,b+1) + u*v*q(a+1,b+1)
A = P[T]; u, w = A[:,1]-A[:,0], A[:,2]-A[:,0]; area = np.abs(u[:,0]*w[:,1]-u[:,1]*w[:,0]) / 2
print('places', len(X), 'triangles', len(T), 'area', area.sum(), 'thinnest', area.min())
edge = [int(i) for i in range(len(P)) if own[i] == 0 and abs(abs(P[i, 0]) - S.EDGE) < 1e-6]
json.dump(dict(P=P.round(6).tolist(), own=own.tolist(), ids=ids.tolist(), T=T.tolist(), N=N, nr=nr, C=C, X=X.round(5).tolist(), edge=edge, EDGE=S.EDGE, HALF=S.HALF), open('mesh.json', 'w'))
