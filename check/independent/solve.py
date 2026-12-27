#!/usr/bin/env python3
"""Independent solver of the field equations in THEORY.md, for the mouths and points of check/core.js.

    python3 solve.py N nc nth out.json        for example 12 48 64: polynomials up to degree N, nc x nth points on a disc

Boundary-integral method.  With s_i = Q_i^T (x - c_i) every harmonic field on the glued space is written
    f(x) = F(s_1) - F(s_2),   F = D[sigma] - S[tau]   (double / single layer on the unit disc),
because the jumps on the two discs are opposite in local axes.  Densities are (1-r^2)^(k-1/2) x polynomial.
Potentials off the disc: plain quadrature of 1/|x-y| and its derivatives (Gauss in sqrt(1-r^2), trapezoid in angle).
Single layer on the disc itself: chords through the target + Gauss-Chebyshev (kernel cancels exactly).

 A: curl A = 2 grad chi, chi scalar problem with W in the place of the velocities;
    A = 2 [Biot-Savart potential of chi] + grad lambda, lambda scalar problem.
 phi = |A|^2/2 - chi^2 + xi, xi harmonic with known jump and known rho^-1/2 rim coefficient.
"""
import sys, json, time
import numpy as np
from scipy.special import eval_jacobi
from scipy.spatial.transform import Rotation

N, nc, nth = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
out = sys.argv[4] if len(sys.argv) > 4 else None
NL = N + 4                       # working polynomial degree
t0 = time.time()

c2 = np.array([1.1, -0.2, 0.6]); c1 = -c2
Q1 = Rotation.from_rotvec([0.5, 0.3, 0.0]).as_matrix()
Q2 = Rotation.from_rotvec([-0.4, 0.6, 0.5]).as_matrix()
P4 = np.array([[0.3, 0.4, 0.2], [-1.0, 0.5, 0.5], [0.4, -1.5, 0.9], [2.5, 1.0, -1.0]])

# ---------- polynomial basis on the disc ----------
modes = [(m, k, cs) for n in range(NL + 1) for m in range(n % 2, n + 1, 2) for k in [(n - m) // 2]
         for cs in ((0,) if m == 0 else (0, 1))]
deg = np.array([m + 2 * k for m, k, cs in modes])
nb = len(modes); low = np.where(deg <= N)[0]

def basis(s, grad=False):
    x, y = s[:, 0], s[:, 1]; z = x + 1j * y; t = 2 * (x * x + y * y) - 1
    B = np.empty((len(s), nb)); Bx = np.empty_like(B) if grad else None; By = np.empty_like(B) if grad else None
    pw = [np.ones_like(z)]
    for m in range(NL + 1): pw.append(pw[-1] * z)
    for j, (m, k, cs) in enumerate(modes):
        c = np.sqrt((2 if m else 1) * (m + 2 * k + 1) / np.pi)
        J = eval_jacobi(k, 0, m, t); part = (np.real, np.imag)[cs]
        H = part(pw[m]); B[:, j] = c * J * H
        if grad:
            dJ = 0 if k == 0 else 0.5 * (k + m + 1) * eval_jacobi(k - 1, 1, m + 1, t)
            hx = part(m * pw[m - 1]) if m else 0; hy = part(1j * m * pw[m - 1]) if m else 0
            Bx[:, j] = c * (dJ * 4 * x * H + J * hx); By[:, j] = c * (dJ * 4 * y * H + J * hy)
    return (B, Bx, By) if grad else B

# projection nodes (exact for degree 2 NL products)
g, w = np.polynomial.legendre.leggauss(NL + 3); r = np.sqrt((g + 1) / 2)
na = 2 * NL + 5; th = 2 * np.pi * np.arange(na) / na
sp = np.stack([np.outer(r, np.cos(th)).ravel(), np.outer(r, np.sin(th)).ravel()], 1)
wp = np.repeat(w / 4 * 2 * np.pi / na, na)
Bp, Bpx, Bpy = basis(sp, True)
PR = Bp.T * wp                                    # values at nodes -> coefficients
D1, D2 = PR @ Bpx, PR @ Bpy
X1, X2 = PR @ (sp[:, :1] * Bp), PR @ (sp[:, 1:] * Bp)
Om = PR @ ((1 - (sp**2).sum(1))[:, None] * Bp)
Lap = D1 @ D1 + D2 @ D2
# single layer on the disc: S[(1-r^2)^(-1/2) q]
nf, nt = NL + 3, NL // 2 + 3
Sm_nodes = np.zeros_like(Bp)
for f in np.pi * np.arange(nf) / nf:
    e = np.array([np.cos(f), np.sin(f)]); b = sp @ e
    h = np.sqrt(b * b + 1 - (sp**2).sum(1))
    for ct in np.cos(np.pi * (np.arange(nt) + 0.5) / nt):
        Sm_nodes += basis(sp + (h * ct - b)[:, None] * e)
Sm = PR @ Sm_nodes * (np.pi / nf) * (np.pi / nt) / (4 * np.pi)
assert abs(Sm @ (PR @ np.ones(len(sp))) - PR @ np.full(len(sp), np.pi / 4)).max() < 1e-12   # disc: S = pi/4

# ---------- off-disc quadrature, measure dS (1-r^2)^(-1/2) = dc dtheta ----------
g, w = np.polynomial.legendre.leggauss(2 * nc); g, w = g[nc:], w[nc:]
tq = 2 * np.pi * (np.arange(nth) + 0.5) / nth; rq = np.sqrt(1 - g * g)
yq = np.stack([np.outer(rq, np.cos(tq)).ravel(), np.outer(rq, np.sin(tq)).ravel(), np.zeros(nc * nth)], 1)
wq = np.repeat(w * 2 * np.pi / nth, nth)
Bq = basis(yq) * wq[:, None]
charge = Bq.sum(0)                               # integral of (1-r^2)^(-1/2) q over the disc

IJ = [(0, 0), (0, 1), (0, 2), (1, 1), (1, 2), (2, 2)]
IJK = [(i, j, k) for i in range(3) for j in range(i, 3) for k in range(j, 3)]
def Sder(X, C, order):
    """S[(1-r^2)^(-1/2) C] and its x-derivatives up to `order` at X (n,3); C (nb, na)."""
    V = Bq @ C; na_ = C.shape[1]; n = len(X)
    R = [np.zeros((3,) * o + (n, na_)) for o in range(order + 1)]
    for a in range(0, n, 400):
        b = slice(a, a + 400); d = X[b][:, None, :] - yq[None]; d = [d[..., i] for i in range(3)]
        i2 = 1 / (d[0]**2 + d[1]**2 + d[2]**2); G = np.sqrt(i2) / (4 * np.pi)
        R[0][b] = G @ V
        if order >= 1:
            G3 = G * i2
            for i in range(3): R[1][i, b] = -(G3 * d[i]) @ V
        if order >= 2:
            G5 = 3 * G3 * i2
            for i, j in IJ:
                v = (G5 * d[i] * d[j] - (G3 if i == j else 0)) @ V
                R[2][i, j, b] = v; R[2][j, i, b] = v
        if order >= 3:
            G7 = 5 * G5 * i2
            for i, j, k in IJK:
                v = -G7 * d[i] * d[j] * d[k]
                if i == j: v = v + G5 * d[k]
                if j == k: v = v + G5 * d[i]
                if i == k: v = v + G5 * d[j]
                v = v @ V
                for p in {(i, j, k), (i, k, j), (j, i, k), (j, k, i), (k, i, j), (k, j, i)}: R[3][p + (b,)] = v
    return R

def scal(X, tau, sig, order):
    """F = D[sig] - S[tau] (coefficients w.r.t. (1-r^2)^(-1/2)) and derivatives."""
    n = tau.shape[1]; R = Sder(X, np.concatenate([tau, sig], 1), order + 1)
    return [-R[o][..., :n] - R[o + 1][2][..., n:] for o in range(order + 1)]
LC = np.zeros((3, 3, 3)); LC[0, 1, 2] = LC[1, 2, 0] = LC[2, 0, 1] = 1; LC[0, 2, 1] = LC[2, 1, 0] = LC[1, 0, 2] = -1
def curlS(X, M, order):
    """b = curl S[M], M (3, nb, na); returns b (3,n,na) and db[j,i] = d_j b_i."""
    n = M.shape[2]; R = Sder(X, np.concatenate(list(M), 1), order + 1)
    r1 = R[1].reshape(3, len(X), 3, n); o = [np.einsum('ijk,jxka->ixa', LC, r1)]
    if order: o.append(np.einsum('ijk,ljxka->lixa', LC, R[2].reshape(3, 3, len(X), 3, n)))
    return o

# ---------- geometry ----------
S3 = np.concatenate([sp, np.zeros((len(sp), 1))], 1)
R12, R21 = Q1.T @ Q2, Q2.T @ Q1
def to2(s): return (c1 + s @ Q1.T - c2) @ Q2      # s'  : point near disc 1 seen from disc 2
def to1(s): return (c2 + s @ Q2.T - c1) @ Q1      # s'' : point near disc 2 seen from disc 1
Xa, Xb = to2(S3), to1(S3); na_, nb_ = R21[:, 2], R12[:, 2]     # directions of d/ds_3 in s', s''
dn = lambda v, T: np.tensordot(v, T, axes=(0, 0))

# ---------- scalar system:  -2{F} + F(s') + F(s'') = h ,  and d/ds_3 of it ----------
I = np.eye(nb)[:, low]; nl = len(low)
def cols(X, nv):
    R = Sder(X, np.concatenate([I, Om @ I], 1), 2)
    val = np.concatenate([-R[0][:, :nl], -R[1][2][:, nl:]], 1)
    der = np.concatenate([-dn(nv, R[1])[:, :nl], -dn(nv, R[2][:, 2])[:, nl:]], 1)
    return val, der
va, da = cols(Xa, na_); vb, db = cols(Xb, nb_)
A11 = np.zeros((2 * nl, 2 * nl))
A11[:nl, :nl] = 2 * (Sm @ I)[low]                               # -2{F}, {F} = -S[tau]
A11[nl:, nl:] = -2 * (Lap @ Sm @ Om @ I)[low]                   # -2{d3 F}, {d3 F} = Lap S[sig]
A11 += np.concatenate([(PR @ (va + vb))[low], (PR @ (da + db))[low]])
import scipy.linalg as sl
LU = sl.lu_factor(A11)
def solve(h, h3):
    """h, h3: node values (n,na) -> coefficient arrays P, Q (nb,na)."""
    x = sl.lu_solve(LU, np.concatenate([(PR @ h)[low], (PR @ h3)[low]]))
    P = np.zeros((nb, h.shape[1])); Q = P.copy(); P[low], Q[low] = x[:nl], x[nl:]; return P, Q
one = np.ones((len(sp), 1)); Pth, Qth = solve(one, 0 * one)     # theta: jump constant 1
def zero_charge(P, Q):
    K = (-(charge @ P) / (charge @ Pth))[None, :]; return P + Pth @ K, Q + Qth @ K, K[0]

# ---------- nine motions ----------
E = np.eye(3); Zr = np.zeros((3, 3))
cd1 = np.concatenate([-E / 2, Zr, Zr]); cd2 = -cd1             # c_i'
W1 = np.concatenate([Zr, E, Zr]); W2 = np.concatenate([Zr, Zr, E])
v1, v2, om1, om2 = (cd1 @ Q1).T, (cd2 @ Q2).T, (W1 @ Q1).T, (W2 @ Q2).T      # local components (3,9)
def uloc(v, om, s): return v[:, None, :] + np.einsum('ijk,ja,xk->ixa', LC, om, s)
def duloc(om, s): return np.repeat(np.einsum('ij,ja->ia', LC[:, :, 2], om)[:, None, :], len(s), 1)  # d/ds3

# chi
Pc, Qc = solve(S3 @ (om1 - om2), one * (om1 - om2)[2]); Pc, Qc, Kc = zero_charge(Pc, Qc)
Pc[:, :3] = Qc[:, :3] = 0
# m = (1-r^2)^(1/2) grad eta, div m = tau_chi
Op = (Om @ Lap - X1 @ D1 - X2 @ D2)[np.ix_(low, low)]
eta = np.zeros((nb, 9)); eta[low] = np.linalg.lstsq(Op, Pc[low], rcond=1e-12)[0]
res_eta = abs(Op @ eta[low] - Pc[low]).max()
M = -np.stack([Om @ D1 @ eta, Om @ D2 @ eta, Om @ Qc])          # b = curl S[M], curl b = grad Chi
V = np.einsum('pq,iqa->ipa', Sm, M)
bm = np.stack([Bp @ D2 @ V[2], -Bp @ D1 @ V[2], Bp @ (D1 @ V[1] - D2 @ V[0])])      # mean of b on the disc
ba, bb = curlS(Xa, M, 0)[0], curlS(Xb, M, 0)[0]
gh = uloc(v1, om1, S3) - uloc(v2, om2, S3) + 4 * bm - 2 * np.einsum('ij,jxa->ixa', R21, bb) - 2 * np.einsum('ij,jxa->ixa', R12, ba)
# h_lambda from its tangential gradient
G1, G2 = PR @ gh[0], PR @ gh[1]
hl = np.zeros((nb, 9)); DD = np.concatenate([D1, D2])[:, 1:]
hl[1:] = np.linalg.lstsq(DD, np.concatenate([G1, G2]), rcond=1e-12)[0]
res_curl = abs(np.concatenate([Bpx @ hl - gh[0], Bpy @ hl - gh[1]]))
centre = basis(np.zeros((1, 2)))
hl[0] -= (centre @ hl)[0] / centre[0, 0]                         # h(0)=0, i.e. K=0
PL, QL = solve(Bp @ hl, gh[2])
P0c, Q0c, KL = zero_charge(PL, QL)
PL[:, 3:], QL[:, 3:] = P0c[:, 3:], Q0c[:, 3:]                    # K=0 for d', zero flux for W

def fieldA(s, C, order):
    """local a = 2 curl S[M] + grad Lambda, Chi, and gradients d_j a_i, d_j Chi for combination C (9,k)."""
    L = scal(s, PL @ C, Om @ QL @ C, order + 1); b = curlS(s, M @ C, order)
    X = scal(s, Pc @ C, Om @ Qc @ C, order)
    return [2 * b[0] + L[1]] + ([2 * b[1] + L[2]] if order else []), X
C9 = np.eye(9); s1P, s2P = (P4 - c1) @ Q1, (P4 - c2) @ Q2
def AW(x, C=C9):
    s1, s2 = (x - c1) @ Q1, (x - c2) @ Q2
    a1, _ = fieldA(s1, C, 0); a2, _ = fieldA(s2, C, 0)
    X1_, X2_ = scal(s1, Pc @ C, Om @ Qc @ C, 1), scal(s2, Pc @ C, Om @ Qc @ C, 1)
    r_ = lambda Q, v: np.einsum('ij,jxa->ixa', Q, v)
    return r_(Q1, a1[0]) - r_(Q2, a2[0]), r_(Q1, X1_[1]) - r_(Q2, X2_[1]), X1_[0] - X2_[0]
AP, wP, chP = AW(P4)

# ---------- phi ----------
st = np.zeros((9, 4))      # states: velocity d' of c_2 - c_1 and both rotations
st[0, 0] = 1; st[5, 1] = 1; st[3, 2] = 1; st[7, 2] = 1
st[:, 3] = [0.3, -0.7, 0.4, 0.5, 0.2, -0.6, -0.3, 0.8, 0.1]
v1s, v2s, o1s, o2s = v1 @ st, v2 @ st, om1 @ st, om2 @ st; Kcs = Kc @ st
def smooth(s):
    """u_1,u_2,v, omega_1,omega_2 at local points."""
    return uloc(v1s, o1s, s), uloc(v2s, o2s, s), s @ o1s, s @ o2s - Kcs
def pval(s, order):
    """p = -(a.v - 2 Chi omega_v) and gradient."""
    a, X = fieldA(s, st, order); u1, u2, w1, w2 = smooth(s); v, wv = u2 - u1, w2 - w1
    o = [-(a[0] * v).sum(0) + 2 * X[0] * wv]
    if order:
        dv = np.einsum('ijk,ja->kia', LC, o2s - o1s)             # dv[k,i] = d_k v_i
        o.append(-np.einsum('jixa,ixa->jxa', a[1], v) - np.einsum('ixa,jia->jxa', a[0], dv)
                 + 2 * X[1] * wv + 2 * X[0][None] * (o2s - o1s)[:, None, :])
    return o
aa, Xca = fieldA(Xa, st, 1); ab, Xcb = fieldA(Xb, st, 1)
rot = lambda R, v: np.einsum('ij,jxa->ixa', R, v)
O1, O2 = -rot(R12, aa[0]), rot(R21, ab[0])
O1n, O2n = -rot(R12, dn(na_, aa[1])), rot(R21, dn(nb_, ab[1]))
u1, u2, w1, w2 = smooth(S3); u1n, u2n = duloc(o1s, S3), duloc(o2s, S3); w1n, w2n = one * o1s[2], one * o2s[2]
At, Atn = (O1 + u1 + O2 + u2) / 2, (O1n + u1n + O2n + u2n) / 2   # mean of A+u on the disc
ct, ctn = (-Xca[0] + w1 + Xcb[0] + w2) / 2, (-dn(na_, Xca[1]) + w1n + dn(nb_, Xcb[1]) + w2n) / 2
v, vn, wv, wvn = u2 - u1, u2n - u1n, w2 - w1, w2n - w1n
hm = (At * v).sum(0) - ((u2**2).sum(0) - (u1**2).sum(0)) / 2 - 2 * ct * wv + w2**2 - w1**2
hmn = (Atn * v + At * vn).sum(0) - (u2 * u2n - u1 * u1n).sum(0) - 2 * ctn * wv - 2 * ct * wvn + 2 * w2 * w2n - 2 * w1 * w1n
pa, pb = pval(Xa, 1), pval(Xb, 1)
rh, rhn = 2 * hm + pa[0] - pb[0], 2 * hmn + dn(na_, pa[1]) - dn(nb_, pb[1])
# rim data of q:  sigma ~ (1-r2)^-1/2 Q0,  tau ~ (1-r2)^-3/2 P0
nr = 4 * NL; tr = 2 * np.pi * np.arange(nr) / nr; rim = np.stack([np.cos(tr), np.sin(tr), 0 * tr], 1)
Br = basis(rim)
ur = smooth(rim); Orim = -(ur[0] + ur[1])         # phi - |A+u_i|^2/2 bounded
Prim, Qrim = Br @ PL @ st, Br @ QL @ st; sO = Orim[0] * rim[:, :1] + Orim[1] * rim[:, 1:2]
q0, p0 = -(-Qrim * sO + Prim * Orim[2]), -(Prim * sO + Qrim * Orim[2])
def ext(f):
    C = np.zeros((nb, f.shape[1]))
    for j, (m, k, cs) in enumerate(modes):
        if k == 0 and m <= N:
            C[j] = ((np.cos, np.sin)[cs](m * tr) @ f) * (2 if m else 1) / nr / np.sqrt((2 if m else 1) * (m + 1) / np.pi)
    return C
C0q, C0p = ext(q0), ext(p0); mm = np.array([m for m, k, cs in modes])[:, None]
res_rim = max(abs(Br @ C0q - q0).max(), abs(Br @ C0p - p0).max())
T0, T1, T2 = -(1 + mm) * C0p, X1 @ C0p, X2 @ C0p                 # f.p. tau = T0 + d1 T1 + d2 T2 (each with weight)
def qsing(s, order):
    n = C0p.shape[1]; R = Sder(s, np.concatenate([T0, T1, T2, C0q], 1), order + 1); o = []
    for k in range(order + 1):
        o.append(-R[k][..., :n] - R[k + 1][0][..., n:2 * n] - R[k + 1][1][..., 2 * n:3 * n] - R[k + 1][2][..., 3 * n:])
    return o
qa, qb = qsing(Xa, 1), qsing(Xb, 1)
q_on = -Bp @ (Sm @ T0 + D1 @ Sm @ T1 + D2 @ Sm @ T2); q_onn = Bp @ (Lap @ Sm @ C0q)
Pq, Qq = solve(rh - (-2 * q_on + qa[0] + qb[0]), rhn - (-2 * q_onn + dn(na_, qa[1]) + dn(nb_, qb[1])))
def phi(x):
    s1, s2 = (x - c1) @ Q1, (x - c2) @ Q2; A, w_, ch = AW(x, st)
    q = lambda s: scal(s, Pq, Om @ Qq, 0)[0] + qsing(s, 0)[0]
    return (A**2).sum(0) / 2 - ch**2 + (pval(s1, 0)[0] + q(s1)) / 2 + (pval(s2, 0)[0] - q(s2)) / 2
phP = phi(P4)

if __name__ == '__main__':
    tail = lambda C: abs(C[deg >= N - 1]).max()
    print(f'N={N} nc={nc} nth={nth}  time {time.time()-t0:.1f}s  coefficient tails: chi {max(tail(Pc),tail(Qc)):.1e} lam {max(tail(PL),tail(QL)):.1e} q {max(tail(Pq),tail(Qq)):.1e}')
    print(f'residuals: eta {res_eta:.1e}  curl-free h {res_curl.max():.1e}  rim fourier {res_rim:.1e}')
    if out:
        json.dump(dict(A=AP.transpose(2, 1, 0).tolist(), w=wP.transpose(2, 1, 0).tolist(), phi=phP.T.tolist()), open(out, 'w'))
