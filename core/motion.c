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

// The surface on which a door lies is a free choice, as only the rims are real. The present doors lie at the angle W.cut and can bulge.
// Beads are given in their coordinates, and the solver joins the fields of both sides on them. Everything fixed in the room is given in
// room coordinates, which belong to the flattest doors. The two differ only for places between both surfaces.
// A bead is a ball or one point of a body. ang: angles around both rims, followed along the path of the bead; pin: 1 held at the place
// `at` in the room, 2 vanishing; wire: axis of the room along which it slides, or -1; part: number of its body.
// stands: held by something solid that begins at `foot` in the room, so that a door passing over it takes the bead through.
// home: the n doors that lead from its place to its room coordinates.
typedef struct { D x[3], v[3], f[3], ang[2], at[3], foot[3], m, r; int stands, pin, in, wire, part, n, home[4]; } Bead;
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
enum { BENT, FLAT }; // the present doors, and the flattest ones
static D SC[2][2];  // sine and cosine of their angles
static D flat;      // angle of the flattest doors
// The first place where the way from x along v goes through the door k, as a share of its length, or 2. y: only places beyond t0 count.
// In the axes of the mouth the door is the part of the surface  s (|p|^2 - 1) = 2 c z  where 2 s z + c (|p|^2 - 1) < 0.
static D cap(int k, int set, const D *x, const D *v, D t0) {
  const D s = SC[set][0], c = SC[set][1];
  D y[3], e[3];
  rel(now.g + k, x, y), tv(now.g[k].Q, v, e);
  const D a = s * dot(e, e), b = s * dot(y, e) - c * e[2], f = s * (dot(y, y) - 1) - 2 * c * y[2], d = b * b - a * f;
  if (d < 0) return 2;
  const D h = b < 0 ? -b + sqrt(d) : -b - sqrt(d), t[2] = {fabs(a) > 1e-14 ? h / a : 2, fabs(h) > 1e-14 ? f / h : 2};
  D first = 2;
  for (int i = 0; i < 2; i++) {
    if (!(t[i] > t0 && t[i] < first && t[i] < 1)) continue;
    D p[3] = {y[0], y[1], y[2]};
    axpy(p, t[i], e);
    if (2 * s * p[2] + c * (dot(p, p) - 1) < 0) first = t[i];
  }
  return first;
}
// Walks through the n points p, which are given as seen from the first one, and lists the doors on the way, without those passed
// forth and back again.
static int way(int set, const D (*p)[3], int n, int *w) {
  D x[3] = {p[0][0], p[0][1], p[0][2]};
  int all[12], na = 0, nw = 0;
  for (int i = 1; i < n; i++) {
    D v[3];
    sub(p[i], p[i - 1], v);
    for (int j = 0; j < na; j++) turn_thru(all[j], v, v);
    for (int first = 1; na < 12; first = 0) {
      const D l = sqrt(dot(v, v)), t0 = first ? 0 : 1e-10 / fmax(l, 1e-10), a = cap(0, set, x, v, t0), b = cap(1, set, x, v, t0), t = fmin(a, b);
      if (t > 1) break;
      const int k = b < a;
      axpy(x, t, v), thru(k, x, x), turn_thru(k, v, v);
      for (int c = 0; c < 3; c++) v[c] *= 1 - t;
      all[na++] = k;
    }
    axpy(x, 1, v);
  }
  for (int i = 0; i < na; i++) if (nw && w[nw - 1] == (all[i] ^ 1)) nw--; else w[nw++] = all[i];
  return nw;
}
// The point x has the angles ang around the rims. Lists the doors that it goes through when the doors turn from there to the angle `to`:
// they sweep over it in the order of the angles. Changes x and ang to the values behind these doors.
static int sweep(D *x, D *ang, D to, int *w) {
  int n = 0;
  while (n < 4) {
    const int k = fabs(ang[1] - to) > fabs(ang[0] - to);
    const D at = ang[k], turn = at > to ? -2 * PI : 2 * PI, low = fmin(at, at + turn);
    if (fabs(at - to) <= PI) break;
    D y[3];
    thru(k, x, x), w[n++] = k;
    rel(now.g + k, x, y), ang[k ^ 1] = at + turn;
    ang[k] = angle(y), ang[k] += 2 * PI * ceil((low - ang[k]) / (2 * PI));
  }
  return n;
}
static void find_home(Bead *b) {
  D x[3] = {b->x[0], b->x[1], b->x[2]}, ang[2] = {b->ang[0], b->ang[1]};
  b->n = sweep(x, ang, flat, b->home);
}
static void go_home(const Bead *b, D *x, D *v) { for (int j = 0; j < b->n; j++) pass(b->home[j], x, v); }
static void go_back(const Bead *b, D *x, D *v) { for (int j = b->n - 1; j >= 0; j--) pass(b->home[j] ^ 1, x, v); }
static D light(const Bead *b) { return b->pin == 1 ? 0 : 1 / b->m; } // inverse mass
static void yield(const Bead *b, const D *f, D *o) { // change of the velocity by the impulse f. A bead on a wire yields only along the wire
  const D m = light(b);
  if (b->wire < 0) { for (int i = 0; i < 3; i++) o[i] = m * f[i]; return; }
  D n[3] = {b->wire == 0, b->wire == 1, b->wire == 2};
  for (int j = b->n - 1; j >= 0; j--) turn_thru(b->home[j] ^ 1, n, n);
  const D a = m * dot(n, f);
  for (int i = 0; i < 3; i++) o[i] = a * n[i];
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
  for (int c = 0; c < 3; c++) q->x[c] = y[c] + b->C[c], q->v[c] = p[c] - A[c] + b->U[c] + T * q->f[c] / q->m;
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
// Gravity as in the games: the same everywhere in the room
static void fly_games(D T) {
  for (int i = 0; i < nb; i++) {
    Bead *b = B + i;
    if (b->pin == 1) continue;
    D f[3] = {b->f[0], b->f[1], b->f[2]};
    now = start, go_home(b, b->x, b->v);
    for (int j = 0; j < b->n; j++) turn_thru(b->home[j], f, f);
    for (int c = 0; c < 3; c++) {
      const D a = W.G[c] + f[c] / b->m;
      b->x[c] += T * b->v[c] + T * T / 2 * a, b->v[c] += T * a;
    }
    now = end, go_back(b, b->x, b->v);
  }
}
// Puts a bead that has flown back on its wire. at: its place in the room at the start of the step
static void on_wire(Bead *b) {
  if (b->wire < 0 || b->pin == 1) return;
  go_home(b, b->x, b->v);
  for (int c = 0; c < 3; c++) if (c != b->wire) b->x[c] = b->at[c], b->v[c] = 0;
  go_back(b, b->x, b->v);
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
// Puts a held bead at its place in the room. A door passing over it changes only its coordinates, unless it stands on something solid
// that already sticks through the door.
static void hold(int i) {
  Bead *b = B + i;
  const Bead old = *b;
  int w[4], same = 1;
  D x[3];
  for (int c = 0; c < 3; c++) b->x[c] = b->at[c], b->v[c] = 0;
  if (b->stands) {
    D p[2][3];
    int through[12];
    for (int c = 0; c < 3; c++) p[0][c] = b->foot[c], p[1][c] = b->at[c];
    const int m = way(FLAT, p, 2, through);
    for (int j = 0; j < m; j++) pass(through[j], b->x, b->v);
  }
  for (int c = 0; c < 3; c++) x[c] = b->x[c];
  for (int k = 0; k < 2; k++) b->ang[k] = follow(now.g + k, x, flat);
  const int n = sweep(x, b->ang, W.cut, w);
  for (int j = 0; j < n; j++) pass(w[j], b->x, b->v), same &= old.n == n && w[j] == (old.home[n - 1 - j] ^ 1);
  find_home(b);
  if (n == old.n && same) return;
  for (int j = 0; j < old.n; j++) note(i, old.home[j]);
  for (int j = 0; j < n; j++) note(i, w[j]);
}
static void doors(int stands) { // stands: whether the beads on something solid are put in their places too
  for (int i = 0; i < nb; i++) {
    Bead *b = B + i;
    if (b->pin == 1) {
      if (stands || !b->stands) hold(i);
      continue;
    }
    for (int k = 0; k < 2; k++) b->ang[k] = follow(now.g + k, b->x, b->ang[k]);
    D x[3] = {b->x[0], b->x[1], b->x[2]};
    int w[4];
    const int n = sweep(x, b->ang, W.cut, w);
    for (int j = 0; j < n; j++) pass(w[j], b->x, b->v), note(i, w[j]);
    find_home(b);
  }
}

// ---- the field at any point, for arrows and smoke --------------------------------------------------------------------------
// Accelerations of the mouths in the last step. Only a jolt, such as a sudden stop, is spread over a tenth of a second, so that the arrows
// do not jump. T: length of the last step; rest: whether the mouths were at rest in it
static struct { D V[2][3], O[2][3], T; int rest; } acc;
static void remember(D T, int rest) {
  const D r = T > 0 ? 1 / T : 0;
  D most = 0;
  for (int k = 0; k < 2; k++) for (int i = 0; i < 3; i++) most = fmax(most, r * fmax(fabs(now.V[k][i] - start.V[k][i]), fabs(now.O[k][i] - start.O[k][i])));
  static D jolt; // seconds since the last one
  jolt = most > 60 ? 0 : jolt + T;
  const D f = T > 0 && jolt < 0.3 ? 1 - exp(-T / 0.1) : 1;
  for (int k = 0; k < 2; k++) for (int i = 0; i < 3; i++) {
    acc.V[k][i] += f * (r * (now.V[k][i] - start.V[k][i]) - acc.V[k][i]);
    acc.O[k][i] += f * (r * (now.O[k][i] - start.O[k][i]) - acc.O[k][i]);
  }
  acc.T = T, acc.rest = rest;
}
static D PT[9 * 4096]; // in: points; out: acceleration of a ball at rest, velocity of space, rotation of space
EXPORT(points) D *points(void) { return PT; }
// A and phi of the flow f at the point y with the angles ang, given in room coordinates. w: the n doors that lead from there to the present
// coordinates, in which the field is known. The two sides of a door see the same velocity v + A relative to it, which gives A here.
static void flow_via(const Flow *f, const D *y, const D *ang, const int *w, int n, D *A, D *phi) {
  const Pose *g = f->S->g;
  D x[3] = {y[0], y[1], y[2]}, u[4][3], q[3], c[3], d[3];
  for (int j = 0; j < n; j++) { // u: the velocity of the other mouth less that of this one, at the point
    const int k = w[j], o = k ^ 1;
    rel(g + k, x, q), cross(f->o[o], q, c), cross(f->o[k], q, d);
    for (int i = 0; i < 3; i++) u[j][i] = f->v[o][i] + c[i] - f->v[k][i] - d[i];
    lab(g + o, q, x);
  }
  flow_at(f, x, ang, A, phi);
  for (int j = n - 1; j >= 0; j--) tv(g[w[j] ^ 1].Q, A, q), axpy(q, 1, u[j]), mv(g[w[j]].Q, q, A);
}
// cut: angle of the doors to whose coordinates the points belong. A ball at rest is at rest in these coordinates.
EXPORT(field_at) void field_at(int m, D cut) {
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
    int w[4];
    D *p = PT + 9 * q, z[3] = {p[0], p[1], p[2]}, ang[2], y[3], A[3], Ar[3], At[3], Aw[3], dA[3][3], phi;
    sub(p, o.C, y);
    for (int k = 0; k < 2; k++) ang[k] = follow(now.g + k, z, cut);
    const int n = sweep(z, ang, W.cut, w);
    flow_via(&f, y, ang, w, n, A, &phi), flow_via(&room, y, ang, w, n, Ar, &phi), flow_via(&change, y, ang, w, n, At, &phi);
    if (!acc.rest) { // the fields also change because the mouths move
      flow_via(&was, y, ang, w, n, Aw, &phi);
      for (int i = 0; i < 3; i++) At[i] += (A[i] - Aw[i]) / acc.T;
    }
    for (int i = 0; i < 3; i++) {
      D L[2], h[2][3], x[3] = {y[0], y[1], y[2]};
      for (int s = 0; s < 2; s++) {
        x[i] = y[i] + (s ? -e : e);
        flow_via(&f, x, ang, w, n, h[s], &phi);
        L[s] = dot(h[s], h[s]) / 2 - dot(o.U, h[s]) - phi; // a ball at rest in the room has the velocity -U in the frame of the midpoint
      }
      for (int j = 0; j < 3; j++) dA[i][j] = (h[0][j] - h[1][j]) / (2 * e);
      p[i] = (L[0] - L[1]) / (2 * e);
    }
    for (int j = 0; j < 3; j++) p[j] += ac[j] - At[j] + o.U[0] * dA[0][j] + o.U[1] * dA[1][j] + o.U[2] * dA[2][j], p[3 + j] = Ar[j];
    p[6] = (dA[1][2] - dA[2][1]) / 2, p[7] = (dA[2][0] - dA[0][2]) / 2, p[8] = (dA[0][1] - dA[1][0]) / 2;
  }
}

// ---- connection with JavaScript --------------------------------------------------------------------------------------------
// beads, 16 numbers each: x3, v3, mass, radius, pin, in the room, axis of its wire or -1, part, stands, force3
// A bead that stands on something solid has its place in the room as x3 and the foot of the solid thing as force3.
// links, 12 numbers each: bead a, bead b, length, radius, slack, visible, number of doors between them, doors5
// params: 0 T, 1 number of beads, 2 number of links, 3 tables of the door, 4 door angle, 5 uniform gravity everywhere (as in the games), 6-8 gravity,
// 9-11 room, 12 rim, 13 wall, 14 friction, 15 bounce, 16 and 52 the two mouths: c3 Q9 V3 O3 at the start and the same at the end of the step.
// 90 angle of the flattest doors. The core writes the beads, the doors of the links, 88 number of passages, 89 number of sounds.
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
  flat = P[90], SC[FLAT][0] = sin(flat), SC[FLAT][1] = cos(flat), SC[BENT][0] = sin(P[4]), SC[BENT][1] = cos(P[4]);
  W.cut = P[4], W.game = P[5] != 0, W.rim = P[12], W.wall = P[13], W.rub = P[14], W.bounce = P[15];
  for (int i = 0; i < 3; i++) W.G[i] = P[6 + i], W.room[i] = P[9 + i];
  for (int k = 0; k < 2; k++) read_mouth(P + 16 + 36 * k, &start, k), read_mouth(P + 34 + 36 * k, &end, k);
  for (int i = 0; i < nb; i++) {
    const D *p = BEADS + 16 * i;
    Bead *b = B + i;
    b->m = p[6], b->r = p[7], b->pin = (int)p[8], b->in = p[9] != 0, b->wire = (int)p[10], b->part = (int)p[11];
    b->stands = p[12] != 0;
    for (int k = 0; k < 3; k++) b->x[k] = b->at[k] = p[k], b->v[k] = p[3 + k], b->f[k] = b->foot[k] = p[13 + k];
    if (b->stands) { b->n = 0; continue; }
    for (int k = 0; k < 2; k++) b->ang[k] = follow(start.g + k, b->x, W.cut);
    now = start;
    find_home(b);
    for (int j = 0; j < b->n; j++) thru(b->home[j], b->at, b->at);
  }
  for (int i = 0; i < nl; i++) {
    const D *p = LINKS + 12 * i;
    Link *l = Lk + i;
    l->a = (int)p[0], l->b = (int)p[1], l->len = p[2], l->r = p[3], l->slack = p[4] != 0, l->show = p[5] != 0, l->nw = (int)p[6];
    for (int j = 0; j < l->nw && j < 5; j++) l->w[j] = (int)p[7 + j];
  }
  for (int i = 0; i < nb; i++) if (B[i].pin == 1 && !(B[i].stands && PARAMS[0] > 0)) hold(i);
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
    else fly_games(T);
    now = end;
    for (int i = 0; i < nb; i++) on_wire(B + i);
    doors(1), collide(T), doors(0);
  } else now = end;
  remember(T, rest);
  write_state();
}
