// Links and contacts as rows of one system. A row is a linear function of the velocities of up to four beads: the speed at which two
// surfaces separate, or at which a link grows. The mouths move with known velocities, so their part of this speed is one number.
enum { LINK, HIT, RUB };
static const D MU = 0.5; // friction of bodies on the walls, for the setting 1
typedef struct Row {
  int kind, nb, b[4];
  D v[4][3], dv[4][3];      // directions for the velocities of the beads, and how a unit impulse changes these velocities
  D speed, m, goal;         // the part of the speed that comes from the mouths; change of the speed by a unit impulse; wanted change
  D lo, hi, lam, err;       // limits of the impulse, the impulse, distance to correct
  const struct Row *on;     // friction: the row that presses the surfaces together. The limit of the impulse is mu times that of `on`
  D mu;
  D in;                     // speed with which the ends of a link approach each other while it turns
  D back, least, loud;      // a knock faster than `least` returns with the share `back` of its speed, and one faster than `loud` is heard
} Row;
static Row RW[MAXR];
static int nr;
static D CH[MAXB][3]; // change of the velocities, or of the places, by all impulses

static Row *row(int kind, D lo, D hi, D err) { // a row that finds no room is dropped
  static Row spare;
  Row *r = nr < MAXR ? RW + nr++ : &spare;
  *r = (Row){.kind = kind, .lo = lo, .hi = hi, .err = err, .least = 0.02, .loud = BIG};
  return r;
}
// Adds w f.u, where u is the velocity of bead b, or of its image seen through the doors of `path` (entered in this order).
static void on_bead(Row *r, int b, const int *path, int np, const D *f, D w) {
  D x[3], u[3] = {0, 0, 0}, d[3] = {f[0], f[1], f[2]};
  for (int i = 0; i < 3; i++) x[i] = B[b].x[i];
  for (int j = 0; j < np; j++) pass(path[j], x, u); // the image of a bead at rest moves with the mouths
  for (int j = np - 1; j >= 0; j--) turn_thru(path[j] ^ 1, d, d);
  r->speed += w * dot(f, u);
  if (B[b].pin == 1) return;
  int j = 0;
  while (j < r->nb && r->b[j] != b) j++;
  if (j == 4) return;
  if (j == r->nb) r->b[r->nb++] = b;
  axpy(r->v[j], w, d);
}
static void on_mouth(Row *r, int k, const D *x, const D *f) { // subtracts f.u, where u is the velocity of the point x of mouth k
  D u[3];
  carried(k, x, u), r->speed -= dot(f, u);
}
// Gauss-Seidel: every row in turn gets the impulse it needs, forwards and backwards. places: the rows correct distances instead of speeds.
static void relax(int rounds, int places) {
  for (int i = 0; i < nb; i++) CH[i][0] = CH[i][1] = CH[i][2] = 0;
  for (int i = 0; i < nr; i++) RW[i].lam = 0;
  for (int it = 0; it < rounds; it++)
    for (int q = 0; q < nr; q++) {
      Row *r = RW + (it & 1 ? nr - 1 - q : q);
      if (r->m < 1e-12 || (places && r->kind == RUB)) continue;
      D l = places ? r->err : r->goal;
      for (int e = 0; e < r->nb; e++) l -= dot(r->v[e], CH[r->b[e]]);
      if (r->on) r->hi = r->mu * r->on->lam, r->lo = -r->hi;
      l = fmin(r->hi, fmax(r->lo, r->lam + l / r->m));
      if (l == r->lam) continue;
      for (int e = 0; e < r->nb; e++) axpy(CH[r->b[e]], l - r->lam, r->dv[e]);
      r->lam = l;
    }
}

// ---- finding contacts ------------------------------------------------------------------------------------------------------
static int near_rim(int k, const D *x, D r, D *n, D *depth, D *p) { // a ball of radius r at x and the rim of mouth k; p: closest point of the ring
  D y[3], v[3];
  rel(now.g + k, x, y);
  const D h = fmax(sqrt(y[0] * y[0] + y[1] * y[1]), 1e-9), e = h - 1, d = sqrt(e * e + y[2] * y[2]);
  if (d >= r + W.rim || d < 1e-9) return 0;
  v[0] = y[0] / h * e / d, v[1] = y[1] / h * e / d, v[2] = y[2] / d;
  mv(now.g[k].Q, v, n), *depth = r + W.rim - d;
  y[0] /= h, y[1] /= h, y[2] = 0;
  lab(now.g + k, y, p);
  return 1;
}
static D side(const D *q) { // distance of a point from the surface of the door, with the sign of its side; q in the axes of the mouth
  const D a = tan(W.cut) / 2, u = 1 - 2 * a * q[2];
  return (q[2] - a * (dot(q, q) - 1)) / sqrt(4 * a * a * (q[0] * q[0] + q[1] * q[1]) + u * u);
}
static void far_end(const Link *l, int *path, D *x, D *v) { // place and velocity of bead b as bead a sees it, and the doors that lead there
  for (int i = 0; i < 3; i++) x[i] = B[l->b].x[i], v[i] = B[l->b].v[i];
  for (int j = 0; j < l->nw; j++) path[j] = l->w[l->nw - 1 - j] ^ 1, pass(path[j], x, v);
}
static void find_links(D T) { // T: time for which the beads will fly on, 0 for none
  for (int l = 0; l < nl; l++) {
    const Link *k = Lk + l;
    if (B[k->a].pin == 1 && B[k->b].pin == 1) continue;
    int path[6];
    D x[3], v[3], u[3];
    far_end(k, path, x, v), sub(x, B[k->a].x, u), sub(v, B[k->a].v, v);
    const D d = sqrt(dot(u, u));
    if (d < 1e-9 || (k->slack && d < k->len * 0.999)) continue;
    for (int i = 0; i < 3; i++) u[i] /= d;
    Row *r = row(LINK, -BIG, k->slack ? 0 : BIG, k->len - d);
    on_bead(r, k->b, path, k->nw, u, 1), on_bead(r, k->a, 0, 0, u, -1);
    const D along = dot(u, v);
    r->in = T / 2 * (dot(v, v) - along * along) / k->len;
  }
}
static Row *touch(int i, const int *path, int np, const D *u, D depth, D back) { // u: direction in which bead i, or its image, is pushed
  Row *r = row(HIT, 0, BIG, depth);
  r->back = back, on_bead(r, i, path, np, u, 1);
  return r;
}
static D into_wall(const D *x, int c, D r, D *u) { // depth of a ball in the nearer wall across the axis c
  for (int i = 0; i < 3; i++) u[i] = i != c ? 0 : x[c] > 0 ? -1 : 1;
  return fabs(x[c]) - W.room[c] + r;
}
// Bodies slide with dry friction, which needs two rows: one along the present motion v and one across it.
static void along(const D *n, const D *v, D t[2][3]) { // n: normal of the surface
  const D *from[2] = {v, fabs(n[0]) < 0.6 ? (D[3]){1, 0, 0} : (D[3]){0, 1, 0}};
  for (int k = 0; k < 2; k++) {
    for (int i = 0; i < 3; i++) t[0][i] = from[k][i] - dot(n, from[k]) * n[i];
    const D s = sqrt(dot(t[0], t[0]));
    for (int i = 0; i < 3; i++) t[0][i] /= s;
    if (s > 1e-9) break;
  }
  cross(n, t[0], t[1]);
}
static Row *dry(const Row *on) {
  Row *r = row(RUB, 0, 0, 0);
  r->on = on, r->mu = MU * W.rub;
  return r;
}
static void find_walls(int i) {
  Bead *b = B + i;
  D u[3];
  int inside = 1;
  for (int c = 0; c < 3; c++) if (into_wall(b->x, c, b->r, u) > 0) inside = 0;
  if (inside) b->in = 1; // walls act on a bead from the moment it is in the room
  if (!b->in) return;
  for (int c = 0; c < 3; c++) {
    const D depth = into_wall(b->x, c, b->r, u);
    if (depth <= 0) continue;
    const int below = c == 2 && u[c] > 0; // the floor returns less than the other walls
    Row *r = touch(i, 0, 0, u, depth, below && W.wall < 0.95 ? 0.733 * W.wall : W.wall);
    r->least = 0.35, r->loud = 0.5;
    if (!b->part) continue;
    D t[2][3];
    along(u, b->v, t);
    for (int j = 0; j < 2; j++) on_bead(dry(r), i, 0, 0, t[j], 1);
  }
}
static void find_beads(D T) {
  for (int i = 0; i < nb; i++) {
    const Bead *b = B + i;
    if (b->pin == 1) continue;
    const D back = b->part ? 0.05 : 0.6;
    D u[3], p[3], depth;
    for (int k = 0; k < 2; k++) if (near_rim(k, b->x, b->r, u, &depth, p)) on_mouth(touch(i, 0, 0, u, depth, back), k, p, u);
    // the part of the ball beyond a door
    for (int k = 0; k < 2; k++) {
      D x[3], q[3];
      rel(now.g + k, b->x, q);
      const D here = side(q);
      if (dot(q, q) > 1 || fabs(here) > b->r) continue;
      thru(k, b->x, x);
      for (int c = 0; c < 4; c++) { // three walls and the rim
        depth = c < 3 ? into_wall(x, c, b->r, u) : 0;
        if (c < 3 ? depth <= 0 || depth >= b->r : !near_rim(k, x, b->r, u, &depth, p)) continue;
        D t[3] = {x[0], x[1], x[2]};
        axpy(t, depth - b->r, u), rel(now.g + (k ^ 1), t, q);
        if (side(q) * here >= 0) continue; // the point of contact is on this side
        Row *r = touch(i, &k, 1, u, depth, back);
        if (c == 3) on_mouth(r, k, p, u);
      }
    }
    find_walls(i);
    // a ball rolling on a wall towards which gravity pulls gets slower
    if (!b->part) for (int c = 0; c < 3; c++) {
      const D s = W.G[c] > 0 ? 1 : W.G[c] < 0 ? -1 : 0;
      if (!s || b->x[c] * s < W.room[c] - b->r - 0.004) continue;
      D v[3] = {b->v[0], b->v[1], b->v[2]};
      v[c] = 0;
      const D speed = sqrt(dot(v, v)), most = b->m * T * W.rub * (0.9 * speed + 0.45);
      if (speed < 1e-9) continue;
      for (int j = 0; j < 3; j++) v[j] /= speed;
      on_bead(row(RUB, -most, most, 0), i, 0, 0, v, 1);
    }
  }
}
static D phase(int k, const D *x) { return follow(now.g + k, x, W.cut) - W.cut; } // angle around the rim, from the door
static void find_pairs(void) {
  static D im[2][MAXB][3], ph[2][MAXB]; // images of the beads near a mouth, and their angles from its door
  static int close[2][MAXB];
  for (int i = 0; i < nb; i++) for (int k = 0; k < 2; k++) {
    D q[3];
    rel(now.g + k, B[i].x, q);
    close[k][i] = dot(q, q) <= 1.2;
    if (close[k][i]) thru(k, B[i].x, im[k][i]), ph[k][i] = phase(k, B[i].x);
  }
  for (int i = 0; i < nb; i++) for (int j = 0; j < nb; j++) {
    const Bead *a = B + i, *b = B + j;
    const D R = a->r + b->r;
    if (i == j || a->pin == 2 || b->pin == 2 || (a->part && a->part == b->part) || (a->pin && b->pin)) continue;
    for (int k = i < j ? -1 : 0; k < 2; k++) { // bead j itself, or its image through door k
      if (k >= 0 && !close[k][j]) continue;
      D u[3];
      sub(a->x, k < 0 ? b->x : im[k][j], u);
      const D d2 = dot(u, u), d = d2 < R * R ? sqrt(d2) : R;
      if (d >= R || d < 1e-9) continue;
      if (k >= 0 && fabs(phase(k ^ 1, a->x) - ph[k][j]) < PI) continue; // on two sides of the door
      for (int c = 0; c < 3; c++) u[c] /= d;
      Row *r = touch(i, 0, 0, u, R - d, W.bounce);
      on_bead(r, j, &k, k >= 0, u, -1), r->loud = 0;
    }
  }
}
// Rods of bodies against rims, balls and the rods of other bodies. A ball counts as a rod without length. Rods that lead through a door
// are only tested against the rims.
static void find_rods(void) {
  typedef struct { int a, b; D c[3], r, reach; } Rod;
  static Rod rods[MAXL + MAXB];
  int m = 0;
  for (int l = 0; l < nl; l++) {
    const Link *k = Lk + l;
    if (!k->show || B[k->a].pin == 2) continue;
    int path[6];
    D x[3], v[3];
    far_end(k, path, x, v);
    for (int e = 0; e < 3; e++) for (int q = 0; q < 2; q++) { // three points of the rod
      const D s = 0.3 + 0.2 * e;
      D y[3], u[3], p[3], depth;
      for (int i = 0; i < 3; i++) y[i] = (1 - s) * B[k->a].x[i] + s * x[i];
      if (!near_rim(q, y, k->r, u, &depth, p)) continue;
      Row *r = row(HIT, 0, BIG, depth);
      on_bead(r, k->a, 0, 0, u, 1 - s), on_bead(r, k->b, path, k->nw, u, s), on_mouth(r, q, p, u);
    }
    if (k->nw) continue;
    Rod *o = rods + m++;
    o->a = k->a, o->b = k->b, o->r = k->r, o->reach = k->len / 2 + k->r;
    for (int i = 0; i < 3; i++) o->c[i] = (B[k->a].x[i] + B[k->b].x[i]) / 2;
  }
  const int nrods = m;
  for (int i = 0; i < nb; i++) {
    if (B[i].wire >= 0 || B[i].pin == 2) continue;
    Rod *o = rods + m++;
    o->a = o->b = i, o->r = o->reach = B[i].r;
    for (int c = 0; c < 3; c++) o->c[c] = B[i].x[c];
  }
#define LIM(v) fmin(1, fmax(0, v))
  for (int i = 0; i < nrods; i++) for (int j = i + 1; j < m; j++) {
    const Rod *p = rods + i, *q = rods + j;
    if (B[p->a].part == B[q->a].part) continue;
    const D far = p->reach + q->reach, *pa = B[p->a].x, *qa = B[q->a].x;
    D v[3], e[3], f[3], w[3];
    sub(p->c, q->c, v);
    if (dot(v, v) > far * far) continue;
    sub(B[p->b].x, pa, e), sub(B[q->b].x, qa, f), sub(pa, qa, w);
    // closest points pa + s e and qa + t f
    const D ee = dot(e, e), ef = dot(e, f), ff = dot(f, f), ew = dot(e, w), fw = dot(f, w), n = ee * ff - ef * ef;
    D s = n > 1e-9 ? LIM((ef * fw - ff * ew) / n) : 0.5;
    const D t = ff > 1e-9 ? LIM((ef * s + fw) / ff) : 0;
    s = LIM((ef * t - ew) / ee);
    for (int a = 0; a < 3; a++) v[a] = w[a] + s * e[a] - t * f[a];
    const D d = sqrt(dot(v, v));
    if (d > p->r + q->r || d < 1e-9) continue;
    for (int a = 0; a < 3; a++) v[a] /= d;
    Row *r = row(HIT, 0, BIG, p->r + q->r - d);
    r->back = 0.5 * W.bounce, r->least = 0.35;
    const int end[4] = {p->a, p->b, q->a, q->b};
    const D share[4] = {1 - s, s, t - 1, -t};
    D slide[3] = {0, 0, 0}, dir[2][3];
    for (int k = 0; k < 4; k++) on_bead(r, end[k], 0, 0, v, share[k]), axpy(slide, share[k], B[end[k]].v);
    along(v, slide, dir);
    for (int j = 0; j < 2; j++) {
      Row *o = dry(r);
      for (int k = 0; k < 4; k++) on_bead(o, end[k], 0, 0, dir[j], share[k]);
    }
  }
}

// Finds what each row needs at the present velocities.
static void aim(void) {
  for (int i = 0; i < nr; i++) {
    Row *r = RW + i;
    D v = r->speed;
    for (int e = 0; e < r->nb; e++) {
      const Bead *b = B + r->b[e];
      for (int c = 0; c < 3; c++) r->dv[e][c] = b->im[c] * r->v[e][c];
      r->m += dot(r->v[e], r->dv[e]), v += dot(r->v[e], b->v);
    }
    r->goal = (r->kind == HIT && v < -r->least ? -r->back * v : -r->in) - v;
    if (v < -r->loud && nhit < 256) hits[nhit][0] = -v, hits[nhit++][1] = B[r->b[0]].r;
  }
}
static void kick(void) { // gives the beads the velocities that the rows need
  relax(24, 0);
  for (int i = 0; i < nb; i++) axpy(B[i].v, 1, CH[i]);
}
static void shift(D rate) { // moves beads until the rows have no distance to correct, and changes their velocities by rate times the shift
  relax(14, 1);
  for (int i = 0; i < nb; i++) axpy(B[i].x, 1, CH[i]), axpy(B[i].v, rate, CH[i]);
}
static void links_only(D T) { nr = 0, find_links(T), aim(); }
// Links act twice in a step. Before the beads fly, those of a turning link get the speed towards each other that keeps them on a circle.
static void turn_links(D T) { links_only(T), kick(); }
// Afterwards the links pull back what has flown apart. They have done this during the whole step, so the velocities change as well. Then
// links and contacts act on the velocities, and beads that still overlap or strain a link are moved.
static void collide(D T) {
  links_only(0), shift(1 / T);
  nr = 0, find_links(0), find_beads(T), find_pairs(), find_rods(), aim(), kick();
  shift(0);
  links_only(0), shift(0);
}
