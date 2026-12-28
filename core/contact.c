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
  const int held = B[b].pin == 1;
  D x[3], u[3], d[3] = {f[0], f[1], f[2]};
  for (int i = 0; i < 3; i++) x[i] = B[b].x[i], u[i] = held ? B[b].v[i] : 0;
  for (int j = 0; j < np; j++) pass(path[j], x, u); // the image of a bead at rest moves with the mouths
  for (int j = np - 1; j >= 0; j--) turn_thru(path[j] ^ 1, d, d);
  r->speed += w * dot(f, u);
  if (held) return;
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
// Whether the way through the n points p, given as seen from the first one, leads through the doors of `path` backwards
static int joins(const D (*p)[3], int n, const int *path, int np) {
  int w[12];
  if (way(BENT, p, n, w) != np) return 0;
  for (int i = 0; i < np; i++) if (w[i] != (path[np - 1 - i] ^ 1)) return 0;
  return 1;
}
// Whether the way to a point on rim k, given as its last point, is open. Both rims are the same ring in space, so the way may also reach
// it through the door k. behind: a door that has to be passed first, or -1
static int reaches(const D (*p)[3], int n, int k, int behind) {
  int w[12];
  const int m = way(BENT, p, n, w);
  int i = 0;
  if (behind >= 0 && (!m || w[i++] != behind)) return 0;
  for (; i < m; i++) if (w[i] != k) return 0;
  return 1;
}
// The walls stand in the room, so the ball is brought to its room coordinates.
static void find_walls(int i, D T) {
  Bead *b = B + i;
  const int nh = b->n;
  int path[5];
  for (int j = 0; j < nh; j++) path[j] = b->home[j];
  D x[3], v[3], u[3];
  for (int c = 0; c < 3; c++) x[c] = b->x[c], v[c] = b->v[c];
  go_home(b, x, v);
  // the part of the ball beyond a door
  for (int k = 0; k < 2; k++) {
    D y[3], q[3];
    sub(x, now.g[k].c, q);
    if (dot(q, q) > (1 + b->r) * (1 + b->r)) continue;
    thru(k, x, y);
    for (int c = 0; c < 3; c++) {
      const D depth = into_wall(y, c, b->r, u);
      if (depth <= 0 || depth >= b->r) continue;
      D p[2][3] = {{x[0], x[1], x[2]}, {y[0], y[1], y[2]}};
      axpy(p[1], depth - b->r, u), thru(k ^ 1, p[1], p[1]);
      int w[12];
      if (way(FLAT, p, 2, w) != 1 || w[0] != k) continue; // the point of contact is on this side
      path[nh] = k, touch(i, path, nh + 1, u, depth, b->part ? 0.05 : 0.6);
    }
  }
  int inside = 1;
  for (int c = 0; c < 3; c++) if (into_wall(x, c, b->r, u) > 0) inside = 0;
  if (inside) b->in = 1; // walls act on a bead from the moment it is in the room
  if (b->in) for (int c = 0; c < 3; c++) {
    const D depth = into_wall(x, c, b->r, u);
    if (depth <= 0) continue;
    const int below = c == 2 && u[c] > 0; // the floor returns less than the other walls
    Row *r = touch(i, path, nh, u, depth, below && W.wall < 0.95 ? 0.733 * W.wall : W.wall);
    r->least = 0.35, r->loud = 0.5;
    if (!b->part) continue;
    D t[2][3];
    along(u, v, t);
    for (int j = 0; j < 2; j++) on_bead(dry(r), i, path, nh, t[j], 1);
  }
  // a ball rolling on a wall towards which gravity pulls gets slower
  if (!b->part) for (int c = 0; c < 3; c++) {
    const D s = W.G[c] > 0 ? 1 : W.G[c] < 0 ? -1 : 0;
    if (!s || x[c] * s < W.room[c] - b->r - 0.004) continue;
    D t[3] = {v[0], v[1], v[2]};
    t[c] = 0;
    const D speed = sqrt(dot(t, t)), most = b->m * T * W.rub * (0.9 * speed + 0.45);
    if (speed < 1e-9) continue;
    for (int j = 0; j < 3; j++) t[j] /= speed;
    on_bead(row(RUB, -most, most, 0), i, path, nh, t, 1);
  }
}
static void find_beads(D T) {
  for (int i = 0; i < nb; i++) {
    const Bead *b = B + i;
    if (b->pin == 1) continue;
    const D back = b->part ? 0.05 : 0.6;
    for (int k = 0; k < 2; k++) {
      D p[2][3] = {{b->x[0], b->x[1], b->x[2]}}, u[3], x[3], at[3], depth;
      if (near_rim(k, b->x, b->r, u, &depth, p[1]) && reaches(p, 2, k, -1)) on_mouth(touch(i, 0, 0, u, depth, back), k, p[1], u);
      // the part of the ball beyond the door k, at the rim of the same mouth
      thru(k, b->x, x);
      if (!near_rim(k, x, b->r, u, &depth, at)) continue;
      thru(k ^ 1, at, p[1]);
      if (reaches(p, 2, k, k)) on_mouth(touch(i, &k, 1, u, depth, back), k, at, u);
    }
    find_walls(i, T);
  }
}
static void find_pairs(void) {
  static D im[2][MAXB][3]; // the beads as seen through each door
  for (int i = 0; i < nb; i++) for (int k = 0; k < 2; k++) thru(k, B[i].x, im[k][i]);
  for (int i = 0; i < nb; i++) for (int j = i + 1; j < nb; j++) {
    const Bead *a = B + i, *b = B + j;
    const D R = a->r + b->r;
    if (a->pin == 2 || b->pin == 2 || (a->part && a->part == b->part) || (a->pin && b->pin)) continue;
    for (int k = -1; k < 2; k++) { // bead j itself, or its image through door k
      const D *y = k < 0 ? b->x : im[k][j];
      D u[3];
      sub(a->x, y, u);
      const D d2 = dot(u, u), d = d2 < R * R ? sqrt(d2) : R;
      if (d >= R || d < 1e-9) continue;
      const D p[2][3] = {{a->x[0], a->x[1], a->x[2]}, {y[0], y[1], y[2]}};
      if (!joins(p, 2, &k, k >= 0)) continue;
      for (int c = 0; c < 3; c++) u[c] /= d;
      Row *r = touch(i, 0, 0, u, R - d, W.bounce);
      on_bead(r, j, &k, k >= 0, u, -1), r->loud = 0;
    }
  }
}
// Rods of bodies against rims, balls and the rods of other bodies. A ball counts as a rod without length. A rod is given as seen from its
// bead a: x is the place of a, e leads to bead b, far lists the doors that bead b goes through to be seen from there.
typedef struct { int a, b, far[6], nf; D x[3], e[3], v[2][3], r, reach; } Rod;
static Rod seen_through(const Rod *q, int k) { // the rod as seen through door k
  Rod o = *q;
  D y[3];
  for (int c = 0; c < 3; c++) y[c] = o.x[c] + o.e[c];
  pass(k, y, o.v[1]), pass(k, o.x, o.v[0]), sub(y, o.x, o.e);
  o.far[o.nf++] = k;
  return o;
}
static void find_rods(void) {
  static Rod rods[MAXL + MAXB];
  int m = 0;
  for (int l = 0; l < nl; l++) {
    const Link *k = Lk + l;
    if (!k->show || B[k->a].pin == 2) continue;
    Rod *o = rods + m++;
    D x[3];
    o->a = k->a, o->b = k->b, o->nf = k->nw, o->r = k->r, o->reach = k->len / 2 + k->r;
    far_end(k, o->far, x, o->v[1]);
    for (int i = 0; i < 3; i++) o->x[i] = B[k->a].x[i], o->e[i] = x[i] - o->x[i], o->v[0][i] = B[k->a].v[i];
    for (int e = 0; e < 3; e++) for (int q = 0; q < 2; q++) { // three points of the rod
      const D s = 0.3 + 0.2 * e;
      D p[3][3], y[3], at[3], u[3], depth;
      for (int i = 0; i < 3; i++) p[0][i] = o->x[i], p[1][i] = o->x[i] + s * o->e[i];
      if (near_rim(q, p[1], o->r, u, &depth, p[2]) && reaches(p, 3, q, -1)) {
        Row *r = row(HIT, 0, BIG, depth);
        on_bead(r, o->a, 0, 0, u, 1 - s), on_bead(r, o->b, o->far, o->nf, u, s), on_mouth(r, q, p[2], u);
      }
      thru(q, p[1], y); // the point beyond the door q, at the rim of the same mouth
      if (!near_rim(q, y, o->r, u, &depth, at)) continue;
      thru(q ^ 1, at, p[2]);
      if (!reaches(p, 3, q, q)) continue;
      Row *r = row(HIT, 0, BIG, depth);
      const Rod g = seen_through(o, q);
      on_bead(r, o->a, &q, 1, u, 1 - s), on_bead(r, o->b, g.far, g.nf, u, s), on_mouth(r, q, at, u);
    }
  }
  const int nrods = m;
  for (int i = 0; i < nb; i++) {
    if (B[i].wire >= 0 || B[i].pin == 2) continue;
    Rod *o = rods + m++;
    *o = (Rod){.a = i, .b = i, .r = B[i].r, .reach = B[i].r};
    for (int c = 0; c < 3; c++) o->x[c] = B[i].x[c], o->v[0][c] = o->v[1][c] = B[i].v[c];
  }
#define LIM(v) fmin(1, fmax(0, v))
  for (int j = 1; j < m; j++) for (int k = -1; k < 2; k++) { // rod j itself, or its image through door k
    const Rod *q = rods + j;
    Rod image;
    if (k >= 0) {
      D c[3] = {q->x[0], q->x[1], q->x[2]};
      axpy(c, 0.5, q->e), sub(c, now.g[k].c, c);
      const D near = 1.6 + q->reach; // no rod of another body beyond the door can touch it farther out
      if (dot(c, c) > near * near) continue;
      image = seen_through(q, k), q = &image;
    }
    for (int i = 0; i < j && i < nrods; i++) {
      const Rod *p = rods + i;
      if (B[p->a].part == B[q->a].part) continue;
      const D far = p->reach + q->reach, *e = p->e, *f = q->e;
      D v[3], w[3];
      sub(p->x, q->x, w);
      for (int a = 0; a < 3; a++) v[a] = w[a] + (e[a] - f[a]) / 2;
      if (dot(v, v) > far * far) continue;
      // closest points p->x + s e and q->x + t f
      const D ee = dot(e, e), ef = dot(e, f), ff = dot(f, f), ew = dot(e, w), fw = dot(f, w), n = ee * ff - ef * ef;
      D s = n > 1e-9 ? LIM((ef * fw - ff * ew) / n) : 0.5;
      const D t = ff > 1e-9 ? LIM((ef * s + fw) / ff) : 0;
      s = LIM((ef * t - ew) / ee);
      for (int a = 0; a < 3; a++) v[a] = w[a] + s * e[a] - t * f[a];
      const D d = sqrt(dot(v, v));
      if (d > p->r + q->r || d < 1e-9) continue;
      D c[4][3];
      for (int a = 0; a < 3; a++) c[0][a] = p->x[a], c[1][a] = c[0][a] + s * e[a], c[2][a] = c[1][a] - v[a], c[3][a] = q->x[a];
      if (!joins(c, 4, &k, k >= 0)) continue;
      for (int a = 0; a < 3; a++) v[a] /= d;
      Row *r = row(HIT, 0, BIG, p->r + q->r - d);
      r->back = 0.5 * W.bounce, r->least = 0.35;
      D slide[3] = {0, 0, 0}, dir[2][3];
      axpy(slide, 1 - s, p->v[0]), axpy(slide, s, p->v[1]), axpy(slide, t - 1, q->v[0]), axpy(slide, -t, q->v[1]);
      along(v, slide, dir);
      for (int o = 0; o < 3; o++) {
        const D *g = o ? dir[o - 1] : v;
        Row *z = o ? dry(r) : r;
        on_bead(z, p->a, 0, 0, g, 1 - s), on_bead(z, p->b, p->far, p->nf, g, s);
        on_bead(z, q->a, &k, k >= 0, g, t - 1), on_bead(z, q->b, q->far, q->nf, g, -t);
      }
    }
  }
}

// Finds what each row needs at the present velocities.
static void aim(void) {
  for (int i = 0; i < nr; i++) {
    Row *r = RW + i;
    D v = r->speed, free = 0;
    for (int e = 0; e < r->nb; e++) {
      const Bead *b = B + r->b[e];
      free += light(b) * dot(r->v[e], r->v[e]);
      yield(b, r->v[e], r->dv[e]);
      r->m += dot(r->v[e], r->dv[e]), v += dot(r->v[e], b->v);
    }
    if (r->m < 1e-3 * free) r->m = 0; // it pushes only where wires or the slice hold the beads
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
