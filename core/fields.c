// The fields of a portal whose two discs move in a given way.
//
//   div A = 0, lap A = 0, lap phi = S:S  with  S = (grad A + (grad A)^T) / 2,  far away A = 0 and phi = -G.x
//   v + A and phi are equal on both sides of the door
//
// The fields are sums of basis functions around the two discs: harmonic functions with a period of two trips around the rim.
// Disc 1 and disc 2 carry the same coefficients with opposite signs, because both sides of the door are the same place.
//   A = +- (grad b.H + curl K.H),   psi = +- a.H,   curl A = 2 grad psi
//   phi = A.A / 2 - psi^2 - sum over the discs k of [(2 o_k.r +- grow) psi_k - u_k.A_k] +- p.H - G.x
// where psi_k and A_k are the parts that belong to disc k, and u_k is the velocity of disc k at the point.
// cfg_build prepares the equations for the coefficients at one place of the discs, flow_build solves them for one motion.
#include "core.h"

// degree, order, sine or cosine, and norm of the basis functions
static int TL[NNMAX + 1], TM[NNMAX + 1], TS[NNMAX + 1];
static D TN[NNMAX + 1];
void basis_init(void) {
  int n = 0;
  for (int l = 0; l <= LMAX; l++)
    for (int m = 0; m <= l; m++)
      for (int s = 0; s < (m ? 2 : 1); s++) {
        D f = 1;
        for (int i = l - m + 1; i <= l + m; i++) f *= i;
        TL[n] = l, TM[n] = m, TS[n] = s, TN[n] = 1 / sqrt(f);
        n++;
      }
}

// Values H and gradients G of the basis functions at p, in the axes of the disc. ang0 is the angle around the rim, continued past pi.
static void basis(const Door *d, const D *p, D ang0, D *H, D *G) {
  const D cut = d->cut;
  const int wide = cut != 0, LE = wide ? d->L + 4 : d->L + 1, K = LE + 1, ne = d->ne;
  static D P[LMAX + 3][LMAX + 3], dP[LMAX + 3][LMAX + 3], q[LMAX + 4][LMAX + 3], dq[LMAX + 3][LMAX + 3], IM[LMAX + 3], CO[LMAX + 2], SI[LMAX + 2];
  D off = sqrt(p[0] * p[0] + p[1] * p[1]);
  D x = off < 1e-5 ? (off ? p[0] / off * 1e-5 : 1e-5) : p[0], y = off < 1e-5 ? (off ? p[1] / off * 1e-5 : 0) : p[1];
  D ang = ang0 - cut, z = p[2], rho = fmax(sqrt(x * x + y * y), 1e-9);
  D sq = 1, la = 1, cx = 1, sx = 0, lz = 0, lr = 0;
  const D rho0 = rho;
  if (cut) {
    D a = tan(cut / 2), u = 1 - a * z, v = a * rho, den = u * u + v * v;
    D z1 = ((z + a) * u - a * rho * rho) / den;
    la = (1 + a * a) / den, sq = sqrt(la);
    cx = (u * u - v * v) / den, sx = 2 * u * v / den;
    lz = sq * a * u / den, lr = -sq * a * v / den;
    rho *= la, z = z1;
  }
  int past = fabs(ang) > PI;
  if (fabs(z) < 1e-9) z = (ang < 0) != past ? -1e-9 : 1e-9;
  D r2 = rho * rho, sg = (z < 0 ? -1 : 1) * (past ? -1 : 1), u = r2 + z * z - 1, S = sqrt(u * u + 4 * z * z);
  D b = u > 0 ? (u + S) / 2 : 2 * z * z / (S - u), Z = sqrt(b), ze = past ? -Z : Z, mu = u > 0 ? z / ze : sg * sqrt((S - u) / 2);
  D mm = fmax(1 - mu * mu, 1e-18), zz1 = 1 + ze * ze, h2 = ze * ze + mu * mu;
  D zr = ze * rho / h2, zz = mu * zz1 / h2, mr = -mu * rho / h2, mz = ze * mm / h2, s1 = sqrt(mm), c1 = sqrt(zz1);
  D th = PI / 2 - atan(ze), si = 1 / c1, co = ze / c1, I = th, sp = 1, pm = 1, cm = 1;
  if (ze > 1) {
    int T = LE + (int)ceil(18 / log(zz1));
    D v = 0, r = pow(si, 2 * T - 1);
    for (int m = T; m > 0; m--) {
      v = (2 * m * v + r * co) / (2 * m - 1);
      r *= zz1;
      if (m - 1 <= LE) IM[m - 1] = v;
    }
  }
  const D safe = 0.5 * pow(10, 9. / (2 * K));
  const int far = ze >= safe, T0 = far ? K + (int)ceil(22 / asinh(ze)) : 0;
  for (int m = 0; m <= LE; m++) {
    if (m) {
      sp = m == 1 ? si : sp * si * si;
      I = ze > 1 ? IM[m] : ((2 * m - 1) * I - sp * co) / (2 * m);
      pm *= (2 * m - 1) * s1, cm *= c1;
    }
    P[m][m] = pm;
    P[m + 1][m] = mu * (2 * m + 1) * pm;
    for (int l = m + 2; l <= K; l++) P[l][m] = ((2 * l - 1) * mu * P[l - 1][m] - (l + m - 1) * P[l - 2][m]) / (l - m);
    for (int l = m; l <= LE; l++) dP[l][m] = ((l + 1) * mu * P[l][m] - (l - m + 1) * P[l + 1][m]) / mm;
    D q0 = cm * I;
    if (!far) {
      q[m][m] = q0;
      q[m + 1][m] = 1 / cm - (2 * m + 1) * ze * q0;
      for (int l = m + 1; l < K; l++) q[l + 1][m] = (-(2 * l + 1) * ze * q[l][m] + (l + m) * q[l - 1][m]) / (l - m + 1);
    } else {
      D a = 0, b2 = 1e-280;
      for (int l = T0; l > m; l--) {
        D c = ((l - m + 1) * a + (2 * l + 1) * ze * b2) / (l + m);
        a = b2, b2 = c;
        if (l - 1 <= K) q[l - 1][m] = b2;
        if (l <= K) q[l][m] = a;
        if (b2 > 1e200) {
          a *= 1e-200, b2 *= 1e-200;
          for (int j = l - 1; j <= K; j++) q[j][m] *= 1e-200;
        }
      }
      D f = q0 / q[m][m];
      for (int l = m; l <= K; l++) q[l][m] *= f;
    }
    for (int l = m; l <= LE; l++) dq[l][m] = -((l - m + 1) * q[l + 1][m] + (l + 1) * ze * q[l][m]) / zz1;
  }
  D cp = x / rho0, sn = y / rho0;
  CO[0] = 1, SI[0] = 0;
  for (int m = 1; m <= LE; m++) CO[m] = CO[m - 1] * cp - SI[m - 1] * sn, SI[m] = SI[m - 1] * cp + CO[m - 1] * sn;
  for (int i = 0; i < ne; i++) {
    int l = TL[i], m = TM[i], s = TS[i];
    D n = TN[i], Pl = P[l][m], ql = q[l][m], A = Pl * ql * n, az = Pl * dq[l][m] * n, am = dP[l][m] * ql * n;
    D dr = az * zr + am * mr, dz = az * zz + am * mz, t = s ? SI[m] : CO[m], dt = s ? m * CO[m] : -m * SI[m];
    D e = sq * A * dt / rho0, er = sq * la * (cx * dr - sx * dz) + lr * A, ez = sq * la * (cx * dz + sx * dr) + lz * A;
    H[i] = sq * A * t;
    G[3 * i] = er * t * cp - e * sn;
    G[3 * i + 1] = er * t * sn + e * cp;
    G[3 * i + 2] = ez * t;
  }
  if (cut) {
    D h = H[0], a = G[0], b = G[1], c = G[2];
    for (int l = 1; l <= LE; l++) {
      int i = l * l;
      D f = d->charge[l];
      H[i] -= f * h, G[3 * i] -= f * a, G[3 * i + 1] -= f * b, G[3 * i + 2] -= f * c;
    }
  }
}

static void lu(D *A, int n, int *p) {
  for (int k = 0; k < n; k++) {
    int q = k;
    for (int i = k + 1; i < n; i++)
      if (fabs(A[i * n + k]) > fabs(A[q * n + k])) q = i;
    p[k] = q;
    if (q != k)
      for (int j = 0; j < n; j++) {
        D t = A[k * n + j];
        A[k * n + j] = A[q * n + j], A[q * n + j] = t;
      }
    D w = 1 / A[k * n + k];
    for (int i = k + 1; i < n; i++) {
      D f = (A[i * n + k] *= w);
      if (f)
        for (int j = k + 1; j < n; j++) A[i * n + j] -= f * A[k * n + j];
    }
  }
}
static void lus(const D *A, int n, const int *p, D *b) {
  for (int k = 0; k < n; k++) {
    int q = p[k];
    D t = b[k];
    b[k] = b[q], b[q] = t;
  }
  for (int i = 1; i < n; i++) {
    D s = b[i];
    for (int k = 0; k < i; k++) s -= A[i * n + k] * b[k];
    b[i] = s;
  }
  for (int k = n - 1; k >= 0; k--) {
    D s = b[k];
    for (int j = k + 1; j < n; j++) s -= A[k * n + j] * b[j];
    b[k] = s / A[k * n + k];
  }
}
static D line(const D *a, const D *b, int n) {
  D s = 0;
  for (int i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

// curl of the vector potential with coefficients K, three per basis function
static void curl(const D *G, const D *K, int ne, D *t) {
  D x = 0, y = 0, z = 0;
  for (int k = 0; k < 3 * ne; k += 3) {
    x += K[k + 2] * G[k + 1] - K[k + 1] * G[k + 2];
    y += K[k] * G[k + 2] - K[k + 2] * G[k];
    z += K[k + 1] * G[k] - K[k] * G[k + 1];
  }
  t[0] = x, t[1] = y, t[2] = z;
}
static void grad(const D *G, const D *c, int n, D *t) {
  D x = 0, y = 0, z = 0;
  for (int j = 0; j < n; j++) x += c[j] * G[3 * j], y += c[j] * G[3 * j + 1], z += c[j] * G[3 * j + 2];
  t[0] = x, t[1] = y, t[2] = z;
}

void cfg_build(Cfg *S, const Door *d, const Pose g[2]) {
  const int N = d->N, M = d->M, ne = d->ne, n = N - 1;
  const D cut = d->cut, e = 1e-5;
  static D X[NMAX][2 * MMAX], J[NMAX][3 * MMAX], AN[MMAX]; // both discs added up: value and slope, gradient; angles
  D sep[3];
  S->d = d;
  sub(g[1].c, g[0].c, sep);
  const int near = cut && dot(sep, sep) < 9;
  for (int j = 0; j < N; j++) {
    for (int i = 0; i < 2 * M; i++) X[j][i] = 0;
    for (int i = 0; i < 3 * M; i++) J[j][i] = 0;
    S->m[j] = d->mean[j];
  }
  for (int k = 0; k < 2; k++) {
    const Pose *q = g + k, *o = g + (k ^ 1);
    const D *R = S->R[k];
    S->g[k] = *q;
    mtm(q->Q, o->Q, S->R[k]), rel(q, o->c, S->at[k]);
    if (near) { // follows the angle around the other rim along the door, from the rim inwards
      D an = 0;
      for (int w = 0; w < d->nway; w++) {
        const int i = d->way_i[w];
        D x[3], y[3];
        lab(q, i < 0 ? d->way + 3 * w : d->Y + 3 * i, x), rel(o, x, y);
        const D t = angle(y);
        an = d->way_r[w] ? wrap(t - cut) + cut : an + wrap(t - an);
        if (i >= 0) AN[i] = an;
      }
    }
    for (int i = 0; i < M; i++) {
      const D *W = d->nn + 3 * i;
      D x[3], y[3], v[3], h[NNMAX], *H = S->H[k] + i * ne, *G = S->G[k] + 3 * i * ne, *Gn = S->Gn[k] + 3 * i * ne;
      lab(q, d->Y + 3 * i, x), rel(o, x, y), tv(R, W, v);
      const D an = near ? AN[i] : wrap(angle(y) - cut) + cut;
      basis(d, y, an, H, G);
      axpy(y, e, v);
      basis(d, y, an + wrap(angle(y) - an), h, Gn);
      for (int j = 0; j < 3 * ne; j++) Gn[j] = (Gn[j] - G[j]) / e;
      for (int j = 0; j < N; j++) {
        D r[3];
        mv(R, G + 3 * j, r);
        X[j][i] += H[j], X[j][M + i] += dot(W, r), S->m[j] -= d->wt[i] * H[j];
        for (int a = 0; a < 3; a++) J[j][3 * i + a] += r[a];
      }
    }
  }
  for (int l = 0; l < n; l++)
    for (int j = 0; j < n; j++) S->LA[l * n + j] = (l == j) - line(d->PG + l * 3 * M, J[j + 1], 3 * M);
  for (int l = 0; l < N; l++) {
    const D *P = d->PS + l * 2 * M;
    for (int j = 0; j < N; j++) S->LB[l * N + j] = (l == j) - line(P, X[j], 2 * M);
    S->lap[l] = 0;
    for (int i = 0; i < M; i++) S->lap[l] += 2 * P[i];
  }
  lu(S->LA, n, S->pA), lu(S->LB, N, S->pB);
  lus(S->LB, N, S->pB, S->lap);
}

// The coefficients c of the harmonic function whose gradient changes by b through the door. b: a vector at every sample point
static void by_grad(const Cfg *S, const D *b, D *c) {
  const int n = S->d->N - 1, W = 3 * S->d->M;
  for (int l = 0; l < n; l++) c[l + 1] = line(S->d->PG + l * W, b, W);
  lus(S->LA, n, S->pA, c + 1);
  c[0] = 0;
}
// The same for a constant change j. Returns how much the function grows on a trip through the portal, besides j.y.
static D potential(const Cfg *S, const D *j, D *c) {
  const Door *d = S->d;
  D b[3 * MMAX], s = 0;
  for (int i = 0; i < 3 * d->M; i++) b[i] = j[i % 3];
  by_grad(S, b, c);
  for (int i = 0; i < d->M; i++) s += d->wt[i] * dot(j, d->Y + 3 * i);
  return s - line(S->m + 1, c + 1, d->N - 1);
}
// The potential of A for discs that move without turning. A does not circulate from centre to centre in the frame of the midpoint,
// so the potential grows by v.(c2 - c1) on a trip, v being the velocity of the midpoint.
static void drift(const Cfg *S, const D *V1, const D *V2, D *c) {
  D a[3], b[3], sep[3];
  tv(S->g[0].Q, V1, a), tv(S->g[1].Q, V2, b), sub(b, a, b), sub(S->g[1].c, S->g[0].c, sep);
  const D s = potential(S, b, c) + (dot(V1, sep) + dot(V2, sep)) / 2;
  for (int j = 0; j < S->d->N; j++) c[j] += s / 2 * S->lap[j];
}

void flow_build(const Cfg *S, const D V[2][3], const D O[2][3], const D *G, Flow *f) {
  const Door *d = S->d;
  const int N = d->N, M = d->M, ne = d->ne;
  D w[3], b[3 * MMAX], c[NMAX], J[2 * MMAX] = {0}, t[3];
  f->S = S, f->still = 1;
  for (int k = 0; k < 2; k++) {
    tv(S->g[k].Q, V[k], f->v[k]), tv(S->g[k].Q, O[k], f->o[k]);
    for (int i = 0; i < 3; i++) if (V[k][i] || O[k][i]) f->still = 0;
  }
  // Gravity needs a harmonic part to be equal on both sides of the door. It is minus the potential of A for discs with velocity G.
  for (int i = 0; i < 3; i++) f->pull[i] = G[i];
  drift(S, G, G, f->p);
  for (int j = 0; j < N; j++) f->p[j] = -f->p[j];
  if (f->still) return;

  // the turning part of A
  sub(f->o[1], f->o[0], w);
  f->grow = potential(S, w, f->a);
  for (int i = 0; i < 3 * ne; i++) f->K[i] = 0;
  for (int i = 0; i < d->nv; i++) f->K[d->vi[i]] += 2 * f->a[d->vj[i]] * d->vf[i];
  // its potential part makes up for what is missing at the door
  for (int i = 0; i < M; i++) {
    cross(w, d->Y + 3 * i, b + 3 * i);
    curl(d->G + 3 * i * ne, f->K, ne, t), axpy(b + 3 * i, -1, t);
    for (int k = 0; k < 2; k++) curl(S->G[k] + 3 * i * ne, f->K, ne, t), mv(S->R[k], t, t), axpy(b + 3 * i, 1, t);
  }
  by_grad(S, b, f->b);
  drift(S, V[0], V[1], c);
  for (int j = 0; j < N; j++) f->b[j] += c[j];

  // The harmonic part of phi makes phi equal on both sides of the door, in value and in slope. The condition at a point of disc k
  // contains only the field of the other disc there, which is smooth. y, n: the point and the normal in the axes of the other disc
  for (int k = 0; k < 2; k++) {
    const int e = k ^ 1;
    const D sg = k ? -1 : 1, *R = S->R[e], *o = f->o[e];
    D dw[3], dv[3];
    mv(R, f->o[k], dw), sub(o, dw, dw), mv(R, f->v[k], dv), sub(f->v[e], dv, dv);
    for (int i = 0; i < M; i++) {
      const D *Y = d->Y + 3 * i, *W = d->nn + 3 * i, *H = S->H[k] + i * ne, *Gr = S->G[k] + 3 * i * ne, *Gn = S->Gn[k] + 3 * i * ne;
      D y[3], n[3], u[3], u1[3], s[3], q[3], A[3], A1[3];
      // the disc itself: velocity, and angular velocity along the point
      cross(f->o[k], Y, u), axpy(u, 1, f->v[k]), cross(f->o[k], W, u1);
      const D r = dot(f->o[k], Y) + sg * f->grow / 2, r1 = dot(f->o[k], W);
      J[i] += sg * (dot(u, u) / 2 - r * r), J[M + i] += sg * (dot(u, u1) - 2 * r * r1);
      // the other disc: its field, and how it moves past this one
      mv(R, W, n), mv(R, u, s), mv(R, Y, y), axpy(y, 1, S->at[e]);
      cross(o, y, q), axpy(q, 1, f->v[e]), sub(q, s, q);
      const D z = dot(o, y) - sg * f->grow / 2 - r, z1 = dot(dw, n), psi = line(f->a, H, N);
      cross(dw, n, s);
      D g[3];
      grad(Gr, f->a, N, g);
      grad(Gr, f->b, N, A), curl(Gr, f->K, ne, t), axpy(A, 1, t);
      grad(Gn, f->b, N, A1), curl(Gn, f->K, ne, t), axpy(A1, 1, t);
      J[i] += dot(q, A) - 2 * z * psi, J[M + i] += dot(s, A) + dot(q, A1) - 2 * (z1 * psi + z * dot(g, n));
    }
  }
  for (int l = 0; l < N; l++) c[l] = line(d->PS + l * 2 * M, J, 2 * M);
  lus(S->LB, N, S->pB, c);
  for (int j = 0; j < N; j++) f->p[j] += c[j];
}

void flow_at(const Flow *f, const D *x, const D *ang, D *A, D *phi) {
  const Cfg *S = f->S;
  const Door *d = S->d;
  const int N = d->N;
  D H[NNMAX], G[3 * NNMAX], psi = 0;
  *phi = -dot(f->pull, x);
  A[0] = A[1] = A[2] = 0;
  for (int k = 0; k < 2; k++) {
    const D sg = k ? -1 : 1;
    D y[3], v[3], c[3], u[3];
    rel(S->g + k, x, y);
    basis(d, y, ang[k] + wrap(angle(y) - ang[k]), H, G);
    *phi += sg * line(f->p, H, N);
    if (f->still) continue;
    const D q = sg * line(f->a, H, N);
    grad(G, f->b, N, v), curl(G, f->K, d->ne, c), cross(f->o[k], y, u);
    for (int i = 0; i < 3; i++) v[i] = sg * (v[i] + c[i]), u[i] += f->v[k][i];
    psi += q, *phi += dot(u, v) - (2 * dot(f->o[k], y) + sg * f->grow) * q;
    mv(S->g[k].Q, v, v), axpy(A, 1, v);
  }
  *phi += dot(A, A) / 2 - psi * psi;
}
