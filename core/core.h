#pragma once
#ifdef __wasm__
#define EXPORT(n) __attribute__((export_name(#n)))
double sin(double), cos(double), tan(double), atan(double), atan2(double, double), log(double), pow(double, double), asinh(double), asin(double), exp(double);
#define sqrt __builtin_sqrt
#define fabs __builtin_fabs
#define ceil __builtin_ceil
#define floor __builtin_floor
#define rint __builtin_rint
static inline double fmax(double a, double b) { return a > b ? a : b; }
static inline double fmin(double a, double b) { return a < b ? a : b; }
#else
#include <math.h>
#include <stdio.h>
#define EXPORT(n)
#endif
typedef double D;
static const D PI = 3.14159265358979323846;
enum { LMAX = 10, NMAX = 49, NNMAX = 121, MMAX = 128 };
typedef struct { D c[3], Q[9]; } Pose;
// Tables of the door, computed by field.js for each order of the solver and each shape of the door.
typedef struct {
  int L, N, M, ne, nv, nway;
  D cut;
  D *Y, *nn, *wt, *PG, *PS, *mean, *G, *vf, *way, *charge;
  int *vj, *vi, *way_i, *way_r;
} Door;
// Both discs at one place. H, G and Gn: the basis functions of the other disc at the sample points of disc k, their gradients and
// the change of the gradients along the normal. R and at: turn and centre of the other disc in the axes of disc k.
// LA, LB: the two systems of equations. lap: the function that grows by 1 on every trip through the portal. m: see potential().
typedef struct {
  const Door *d;
  Pose g[2];
  D R[2][9], at[2][3], H[2][MMAX * NNMAX], G[2][3 * MMAX * NNMAX], Gn[2][3 * MMAX * NNMAX];
  D LA[NMAX * NMAX], LB[NMAX * NMAX], lap[NMAX], m[NMAX];
  int pA[NMAX], pB[NMAX];
} Cfg;
// The fields for one motion of the discs and one gravity far away. The motion of a ball follows from L = |v + A|^2 / 2 - phi.
// v, o: velocity and angular velocity of each disc in its axes. a, b, K, p: coefficients of psi, of the two parts of A and of the
// harmonic part of phi. grow: how much psi grows on a trip through the portal, besides w.y.
typedef struct {
  const Cfg *S;
  int still;
  D v[2][3], o[2][3], pull[3], a[NMAX], b[NMAX], K[3 * NNMAX], p[NMAX], grow;
} Flow;

static inline D dot(const D *a, const D *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static inline void cross(const D *a, const D *b, D *o) {
  D x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0];
  o[0] = x, o[1] = y, o[2] = z;
}
static inline void sub(const D *a, const D *b, D *o) { for (int i = 0; i < 3; i++) o[i] = a[i] - b[i]; }
static inline void axpy(D *o, D f, const D *a) { for (int i = 0; i < 3; i++) o[i] += f * a[i]; }
static inline void mv(const D *Q, const D *v, D *o) {
  D a = v[0], b = v[1], c = v[2];
  for (int i = 0; i < 3; i++) o[i] = Q[3 * i] * a + Q[3 * i + 1] * b + Q[3 * i + 2] * c;
}
static inline void tv(const D *Q, const D *v, D *o) {
  D a = v[0], b = v[1], c = v[2];
  for (int i = 0; i < 3; i++) o[i] = Q[i] * a + Q[3 + i] * b + Q[6 + i] * c;
}
static inline void mtm(const D *A, const D *B, D *o) { // A^T B
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) o[3 * i + j] = A[i] * B[j] + A[3 + i] * B[3 + j] + A[6 + i] * B[6 + j];
}
static inline void mm(const D *A, const D *B, D *o) {
  D r[9];
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) r[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j];
  for (int i = 0; i < 9; i++) o[i] = r[i];
}
static inline void rel(const Pose *g, const D *x, D *y) { D v[3]; sub(x, g->c, v); tv(g->Q, v, y); }
static inline void lab(const Pose *g, const D *y, D *x) { mv(g->Q, y, x); axpy(x, 1, g->c); }
static inline D angle(const D *y) { return atan2(2 * y[2], dot(y, y) - 1); }
static inline D wrap(D a) { return a - 2 * PI * rint(a / (2 * PI)); }

extern Door DOORS[];
void basis_init(void);
void cfg_build(Cfg *S, const Door *d, const Pose g[2]);
// V, O: velocities and angular velocities of the discs. G: gravity far away
void flow_build(const Cfg *S, const D V[2][3], const D O[2][3], const D *G, Flow *f);
// A and phi at the point x. ang: its angles around both rims, on the side of the door where the ball is
void flow_at(const Flow *f, const D *x, const D *ang, D *A, D *phi);
