// Motion of balls, bodies and ropes near two mouths whose motion is given.
//
// A step gets the places and velocities of both mouths at its start and at its end. The beads are followed in the frame of the midpoint of
// the mouths, where the pull far away is G minus the acceleration of the midpoint. For each bead
//   L = |v + A|^2 / 2 - phi
// per unit of mass, with the fields A and phi of fields.c for the present motion of the mouths. The momentum p = v + A changes with the
// gradient of L at fixed v.
//
// The order of a step: links act on turning bodies, every bead moves on its own, beads pass through doors, links and contacts act (contact.c),
// and beads that these have pushed through a door pass as well.
#include "core.h"
enum { MAXB = 420, MAXL = 2600, MAXR = 5200 };
static const D BIG = 1e30;

// A bead is a ball or one point of a body. im: inverse mass along each axis of the room, 0 for a pinned bead and across a wire.
// ang: angles around both rims, followed along the path of the bead; pin: 1 pinned, 2 vanishing; part: number of its body.
typedef struct { D x[3], v[3], f[3], im[3], ang[2], m, r; int pin, in, wire, part; } Bead;
// A link leads from bead a to bead b through the doors w[0], w[1], ...
typedef struct { int a, b, slack, show, nw, w[6]; D len, r; } Link;
typedef struct { Pose g[2]; D V[2][3], O[2][3]; } Mouths; // places, velocities and angular velocities
static Mouths start, end, now; // at the start of the step, at its end, and at present
static struct { D cut, G[3], room[3], rim, wall, rub, bounce; int game; } W; // game: G everywhere, as in the games
static Bead B[MAXB];
static Link Lk[MAXL];
static int nb, nl;
static int ev[4096], nev; // passages: bead, mouth
static D hits[256][2];    // knocks: speed, radius
static int nhit;

static D follow(const Pose *q, const D *x, D was) { D y[3]; rel(q, x, y); return was + wrap(angle(y) - was); } // angle around the rim
static void thru(int k, const D *x, D *o) { D y[3]; rel(now.g + k, x, y), lab(now.g + (k ^ 1), y, o); }
static void turn_thru(int k, const D *v, D *o) { D y[3]; tv(now.g[k].Q, v, y), mv(now.g[k ^ 1].Q, y, o); }
static void carried(int k, const D *x, D *v) { // velocity of a point x that moves with mouth k
  D r[3];
  sub(x, now.g[k].c, r), cross(now.O[k], r, v), axpy(v, 1, now.V[k]);
}
static void pass(int k, D *x, D *v) { // into mouth k and out of the other one, with the same velocity relative to both
  D u[3];
  carried(k, x, u), sub(v, u, v);
  thru(k, x, x), turn_thru(k, v, v);
  carried(k ^ 1, x, u), axpy(v, 1, u);
}
#include "contact.c"

// ---- fields during a step --------------------------------------------------------------------------------------------------
static Cfg cfgs[2], *CF[2] = {cfgs, cfgs + 1}; // at the start and at the end of a step; d = 0: empty
static int door;                               // tables in use
void forget_fields(void) { cfgs[0].d = cfgs[1].d = 0; }
static const Cfg *place(Cfg *S, const Mouths *m) { // S for the mouths at m, computed only if they have moved relative to each other
  Pose g[2] = {m->g[0], m->g[1]};
  D off = S->d == DOORS + door ? 0 : 1;
  for (int k = 0; k < 2; k++) {
    for (int i = 0; i < 3; i++) g[k].c[i] = (m->g[k].c[i] - m->g[k ^ 1].c[i]) / 2, off = fmax(off, fabs(g[k].c[i] - S->g[k].c[i]));
    for (int i = 0; i < 9; i++) off = fmax(off, fabs(g[k].Q[i] - S->g[k].Q[i]));
  }
  if (off > 1e-12) cfg_build(S, DOORS + door, g);
  return S;
}
// The motion of the mouths in the frame of their midpoint. C, U: place and velocity of the midpoint
typedef struct { D C[3], U[3], V[2][3], O[2][3]; } Motion;
static void split(const D V[2][3], D *U, D R[2][3]) { // mean of two vectors, and their differences from it
  for (int i = 0; i < 3; i++) U[i] = (V[0][i] + V[1][i]) / 2, R[0][i] = V[0][i] - U[i], R[1][i] = V[1][i] - U[i];
}
static void motion(const Mouths *m, Motion *o) {
  split(m->V, o->U, o->V);
  for (int i = 0; i < 3; i++) o->C[i] = (m->g[0].c[i] + m->g[1].c[i]) / 2, o->O[0][i] = m->O[0][i], o->O[1][i] = m->O[1][i];
}
// The fields at the start, in the middle and at the end of a step (e = 0, 1, 2). The middle is the mean of the fields for the places at the
// start, f[0][1], and at the end, f[1][0], both with the mean motion. The fields of mouths at rest are the same at all times.
typedef struct { Flow f[2][2]; int rest; } Span;
static void span_at(const Span *s, int e, const D *y, const D *ang, D *A, D *phi) {
  if (s->rest) e = 0;
  flow_at(e < 2 ? &s->f[0][e] : &s->f[1][1], y, ang, A, phi);
  if (e != 1) return;
  D a[3], f;
  flow_at(&s->f[1][0], y, ang, a, &f);
  for (int i = 0; i < 3; i++) A[i] = (A[i] + a[i]) / 2;
  *phi = (*phi + f) / 2;
}
static void push(const Span *s, int e, const D *y, const D *ang, const D *p, D *v, D *dp) { // velocity, and change of the momentum
  D A[3], phi;
  span_at(s, e, y, ang, A, &phi), sub(p, A, v);
  for (int i = 0; i < 3; i++) {
    D x[3] = {y[0], y[1], y[2]}, L[2];
    for (int q = 0; q < 2; q++) {
      x[i] = y[i] + (q ? -2e-4 : 2e-4);
      span_at(s, e, x, ang, A, &phi);
      L[q] = dot(v, A) + dot(A, A) / 2 - phi;
    }
    dp[i] = (L[0] - L[1]) / 4e-4;
  }
}
// One Runge-Kutta step of a bead, of order 4. For the beads of bodies, which links hold in shape, order 2 is enough.
static void fly(const Span *s, const Motion *a, const Motion *b, D T, Bead *q) {
  static const D weight[2][4] = {{1 / 6., 1 / 3., 1 / 3., 1 / 6.}, {0, 1}};
  static const int at[4] = {0, 1, 1, 2};
  const int body = q->part && q->wire < 0, stages = body ? 2 : 4;
  D y[3], p[3], A[3], phi, k[4][3], l[4][3];
  sub(q->x, a->C, y), sub(q->v, a->U, p);
  span_at(s, 0, y, q->ang, A, &phi), axpy(p, 1, A);
  for (int j = 0; j < stages; j++) {
    D u[3] = {y[0], y[1], y[2]}, v[3] = {p[0], p[1], p[2]};
    if (j) axpy(u, at[j] * T / 2, k[j - 1]), axpy(v, at[j] * T / 2, l[j - 1]);
    push(s, at[j], u, q->ang, v, k[j], l[j]);
  }
  for (int j = 0; j < stages; j++) axpy(y, T * weight[body][j], k[j]), axpy(p, T * weight[body][j], l[j]);
  span_at(s, 2, y, q->ang, A, &phi);
  for (int c = 0; c < 3; c++) if (q->im[c]) q->x[c] = y[c] + b->C[c], q->v[c] = p[c] - A[c] + b->U[c] + T * q->f[c] * q->im[c];
}
static int resting(void) {
  D s = 0;
  for (int k = 0; k < 2; k++) {
    for (int i = 0; i < 3; i++) s += fabs(end.g[k].c[i] - start.g[k].c[i]) + fabs(start.V[k][i]) + fabs(end.V[k][i]) + fabs(start.O[k][i]) + fabs(end.O[k][i]);
    for (int i = 0; i < 9; i++) s += fabs(end.g[k].Q[i] - start.g[k].Q[i]);
  }
  return s < 1e-12;
}
static int fly_all(D T) { // returns 1 if the mouths are at rest
  static Span s;
  Motion a, b, mid;
  D G[3];
  motion(&start, &a), motion(&end, &b), mid = a;
  for (int i = 0; i < 3; i++) {
    G[i] = W.G[i] - (b.U[i] - a.U[i]) / T;
    for (int k = 0; k < 2; k++) mid.V[k][i] = (a.V[k][i] + b.V[k][i]) / 2, mid.O[k][i] = (a.O[k][i] + b.O[k][i]) / 2;
  }
  s.rest = resting();
  const Cfg *S = place(CF[0], &start);
  flow_build(S, a.V, a.O, G, &s.f[0][0]);
  if (!s.rest) {
    const Cfg *E = place(CF[1], &end);
    flow_build(S, mid.V, mid.O, G, &s.f[0][1]), flow_build(E, mid.V, mid.O, G, &s.f[1][0]), flow_build(E, b.V, b.O, G, &s.f[1][1]);
    Cfg *t = CF[0];
    CF[0] = CF[1], CF[1] = t; // the end is the start of the next step
  }
  for (int i = 0; i < nb; i++) if (B[i].pin != 1) fly(&s, &a, &b, T, B + i);
  return s.rest;
}

// ---- passages --------------------------------------------------------------------------------------------------------------
static void tidy(Link *l) { // a door passed forth and back again does not count
  for (int i = 0; i < l->nw - 1;)
    if (l->w[i + 1] == (l->w[i] ^ 1)) {
      for (int j = i; j < l->nw - 2; j++) l->w[j] = l->w[j + 2];
      l->nw -= 2, i = i ? i - 1 : 0;
    } else i++;
}
static void note(int b, int k) { // bead b has passed into mouth k
  if (nev < 2000) ev[2 * nev] = b, ev[2 * nev + 1] = k, nev++;
  for (int i = 0; i < nl; i++) {
    Link *l = Lk + i;
    if (l->nw >= 5) continue;
    if (l->a == b) {
      for (int j = l->nw; j > 0; j--) l->w[j] = l->w[j - 1];
      l->w[0] = k ^ 1, l->nw++;
    }
    if (l->b == b) l->w[l->nw++] = k;
    if (l->a == b || l->b == b) tidy(l);
  }
}
static void doors(void) {
  for (int i = 0; i < nb; i++) {
    Bead *b = B + i;
    if (b->pin == 1) continue;
    for (int k = 0; k < 2; k++) b->ang[k] = follow(now.g + k, b->x, b->ang[k]);
    for (int t = 0; t < 3; t++) {
      const int k = fabs(b->ang[0] - W.cut) > PI ? 0 : fabs(b->ang[1] - W.cut) > PI ? 1 : -1;
      if (k < 0) break;
      pass(k, b->x, b->v), note(i, k);
      for (int q = 0; q < 2; q++) b->ang[q] = follow(now.g + q, b->x, W.cut);
    }
  }
}

// ---- the field at any point, for arrows and smoke --------------------------------------------------------------------------
// Accelerations of the mouths, smoothed over a tenth of a second, so that a jolt does not make every arrow jump. T: length of the last step;
// rest: whether the mouths were at rest in it
static struct { D V[2][3], O[2][3], T; int rest; } acc;
static void remember(D T, int rest) {
  const D f = T > 0 ? 1 - exp(-T / 0.1) : 1, r = T > 0 ? 1 / T : 0;
  for (int k = 0; k < 2; k++) for (int i = 0; i < 3; i++) {
    acc.V[k][i] += f * (r * (now.V[k][i] - start.V[k][i]) - acc.V[k][i]);
    acc.O[k][i] += f * (r * (now.O[k][i] - start.O[k][i]) - acc.O[k][i]);
  }
  acc.T = T, acc.rest = rest;
}
static D PT[9 * 4096]; // in: points; out: acceleration of a ball at rest, velocity of space, rotation of space
EXPORT(points) D *points(void) { return PT; }
EXPORT(field_at) void field_at(int m) {
  static Flow f, was, change, room; // for the present motion, for the same motion at the start of the step, for the acceleration, seen from the room
  static const D none[3];
  const Cfg *S = place(CF[0], &now);
  const D e = 1e-3;
  Motion o;
  D ac[3], a[2][3], G[3];
  motion(&now, &o), split(acc.V, ac, a), sub(W.G, ac, G);
  flow_build(S, o.V, o.O, G, &f), flow_build(S, a, acc.O, none, &change), flow_build(S, now.V, now.O, none, &room);
  if (!acc.rest) flow_build(CF[1], o.V, o.O, none, &was);
  for (int q = 0; q < m; q++) {
    D *p = PT + 9 * q, y[3], ang[2], A[3], Ar[3], At[3], Aw[3], dA[3][3], phi;
    sub(p, o.C, y);
    for (int k = 0; k < 2; k++) ang[k] = follow(S->g + k, y, W.cut);
    flow_at(&f, y, ang, A, &phi), flow_at(&room, y, ang, Ar, &phi), flow_at(&change, y, ang, At, &phi);
    if (!acc.rest) { // the fields also change because the mouths move
      flow_at(&was, y, ang, Aw, &phi);
      for (int i = 0; i < 3; i++) At[i] += (A[i] - Aw[i]) / acc.T;
    }
    for (int i = 0; i < 3; i++) {
      D L[2], b[2][3], x[3] = {y[0], y[1], y[2]};
      for (int s = 0; s < 2; s++) {
        x[i] = y[i] + (s ? -e : e);
        flow_at(&f, x, ang, b[s], &phi);
        L[s] = dot(b[s], b[s]) / 2 - dot(o.U, b[s]) - phi; // a ball at rest in the room has the velocity -U in the frame of the midpoint
      }
      for (int j = 0; j < 3; j++) dA[i][j] = (b[0][j] - b[1][j]) / (2 * e);
      p[i] = (L[0] - L[1]) / (2 * e);
    }
    for (int j = 0; j < 3; j++) p[j] += ac[j] - At[j] + o.U[0] * dA[0][j] + o.U[1] * dA[1][j] + o.U[2] * dA[2][j], p[3 + j] = Ar[j];
    p[6] = (dA[1][2] - dA[2][1]) / 2, p[7] = (dA[2][0] - dA[0][2]) / 2, p[8] = (dA[0][1] - dA[1][0]) / 2;
  }
}

// ---- connection with JavaScript --------------------------------------------------------------------------------------------
// beads, 16 numbers each: x3, v3, mass, radius, pin, in the room, axis of its wire or -1, part, -, force3
// links, 12 numbers each: bead a, bead b, length, radius, slack, visible, number of doors between them, doors5
// params: 0 T, 1 number of beads, 2 number of links, 3 tables of the door, 4 door angle, 5 uniform gravity everywhere (as in the games), 6-8 gravity,
// 9-11 room, 12 rim, 13 wall, 14 friction, 15 bounce, 16 and 52 the two mouths: c3 Q9 V3 O3 at the start and the same at the end of the step.
// The core writes the beads, the doors of the links, 88 number of passages, 89 number of sounds.
static D BEADS[MAXB * 16], LINKS[MAXL * 12], PARAMS[96];
EXPORT(beads) D *beads(void) { return BEADS; }
EXPORT(links) D *links(void) { return LINKS; }
EXPORT(params) D *params(void) { return PARAMS; }
EXPORT(events) int *events(void) { return ev; }
EXPORT(sounds) D *sounds(void) { return hits[0]; }
static void read_mouth(const D *p, Mouths *m, int k) {
  for (int i = 0; i < 3; i++) m->g[k].c[i] = p[i], m->V[k][i] = p[12 + i], m->O[k][i] = p[15 + i];
  for (int i = 0; i < 9; i++) m->g[k].Q[i] = p[3 + i];
}
static void read_state(void) {
  const D *P = PARAMS;
  nb = (int)P[1], nl = (int)P[2], door = (int)P[3], nev = nhit = 0;
  W.cut = P[4], W.game = P[5] != 0, W.rim = P[12], W.wall = P[13], W.rub = P[14], W.bounce = P[15];
  for (int i = 0; i < 3; i++) W.G[i] = P[6 + i], W.room[i] = P[9 + i];
  for (int k = 0; k < 2; k++) read_mouth(P + 16 + 36 * k, &start, k), read_mouth(P + 34 + 36 * k, &end, k);
  for (int i = 0; i < nb; i++) {
    const D *p = BEADS + 16 * i;
    Bead *b = B + i;
    b->m = p[6], b->r = p[7], b->pin = (int)p[8], b->in = p[9] != 0, b->wire = (int)p[10], b->part = (int)p[11];
    for (int k = 0; k < 3; k++) {
      b->im[k] = b->pin == 1 || (b->wire >= 0 && b->wire != k) ? 0 : 1 / b->m;
      b->x[k] = p[k], b->v[k] = p[3 + k], b->f[k] = p[13 + k];
    }
    for (int k = 0; k < 2; k++) b->ang[k] = follow(start.g + k, b->x, W.cut);
  }
  for (int i = 0; i < nl; i++) {
    const D *p = LINKS + 12 * i;
    Link *l = Lk + i;
    l->a = (int)p[0], l->b = (int)p[1], l->len = p[2], l->r = p[3], l->slack = p[4] != 0, l->show = p[5] != 0, l->nw = (int)p[6];
    for (int j = 0; j < l->nw && j < 5; j++) l->w[j] = (int)p[7 + j];
  }
}
static void write_state(void) {
  for (int i = 0; i < nb; i++) {
    D *p = BEADS + 16 * i;
    for (int k = 0; k < 3; k++) p[k] = B[i].x[k], p[3 + k] = B[i].v[k];
    p[9] = B[i].in;
  }
  for (int i = 0; i < nl; i++) {
    D *p = LINKS + 12 * i;
    p[6] = Lk[i].nw;
    for (int j = 0; j < Lk[i].nw && j < 5; j++) p[7 + j] = Lk[i].w[j];
  }
  PARAMS[88] = nev, PARAMS[89] = nhit;
}
// One step. T = 0 only prepares field_at for the given places and velocities of the mouths.
EXPORT(step) void step(void) {
  const D T = PARAMS[0];
  int rest = 1;
  read_state();
  if (T > 0) {
    now = start, turn_links(T);
    if (!W.game) rest = fly_all(T);
    else for (int i = 0; i < nb; i++) for (int c = 0; c < 3; c++) {
      Bead *b = B + i;
      const D a = W.G[c] + b->f[c] * b->im[c];
      if (b->im[c]) b->x[c] += T * b->v[c] + T * T / 2 * a, b->v[c] += T * a;
    }
    now = end, doors(), collide(T), doors();
  } else now = end;
  remember(T, rest);
  write_state();
}
