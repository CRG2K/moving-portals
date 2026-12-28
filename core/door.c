// Memory, and the tables of the door that JavaScript hands over.
#include "core.h"
enum { HEAP = 32 << 20, NDOORS = 24 };
static unsigned char heap[HEAP] __attribute__((aligned(16)));
static unsigned long used = 0;
void *grab(unsigned long n) {
  void *p = heap + used;
  used += (n + 15) & ~15ul;
  return used > HEAP ? 0 : p;
}
Door DOORS[NDOORS];
static int ndoors = 0;
// Reserves room for a set of tables, with at most M sample points and nv entries in the table of the curl, and returns its number. The addresses of its
// arrays are read with door_at and filled from outside. door_set changes the shape of the door of an existing set.
EXPORT(door_new) int door_new(int L, int M, int nway, int nv) {
  if (!ndoors) basis_init();
  if (ndoors == NDOORS) return -1;
  Door *d = DOORS + ndoors;
  const int N = (L + 1) * (L + 1), NN = (L + 2) * (L + 2);
  d->L = L, d->N = N, d->M = M, d->nway = nway;
#define R(n) grab(sizeof(D) * (n))
  d->Y = R(3 * M), d->nn = R(3 * M), d->wt = R(M), d->PG = R(3 * M * (N - 1)), d->PS = R(2 * M * N), d->mean = R(N), d->G = R(3 * M * NN);
  d->vf = R(nv), d->way = R(3 * nway), d->wn = R(M);
  d->vj = R(nv), d->vi = R(nv), d->way_i = R(nway), d->way_r = R(nway);
  return d->way_r ? ndoors++ : -1;
}
void forget_fields(void);
EXPORT(door_set) void door_set(int i, D cut, int M, int nway, int nv, int ne) {
  DOORS[i].cut = cut, DOORS[i].M = M, DOORS[i].nway = nway, DOORS[i].nv = nv, DOORS[i].ne = ne;
  forget_fields();
}
EXPORT(door_at) void *door_at(int i, int w) {
  Door *d = DOORS + i;
  void *p[] = {d->Y, d->nn, d->wt, d->PG, d->PS, d->mean, d->G, d->vf, d->way, d->wn, d->vj, d->vi, d->way_i, d->way_r};
  return p[w];
}
// The fields at single points, for the tests. IO holds the discs (centre and turn of each), their velocities, their angular velocities and
// the gravity; then a point, and gets A and phi there.
static Cfg TC;
static Flow TF;
static D IO[64];
EXPORT(io) D *io(void) { return IO; }
EXPORT(test_build) void test_build(int d) {
  Pose g[2];
  D V[2][3], O[2][3];
  for (int k = 0; k < 2; k++) {
    for (int i = 0; i < 12; i++) (i < 3 ? g[k].c : g[k].Q - 3)[i] = IO[12 * k + i];
    for (int i = 0; i < 3; i++) V[k][i] = IO[24 + 3 * k + i], O[k][i] = IO[30 + 3 * k + i];
  }
  cfg_build(&TC, DOORS + d, g);
  flow_build(&TC, V, O, IO + 36, &TF);
}
EXPORT(test_at) void test_at(void) {
  D ang[2], y[3];
  const D cut = TC.d->cut;
  for (int k = 0; k < 2; k++) rel(TC.g + k, IO, y), ang[k] = wrap(angle(y) - cut) + cut;
  flow_at(&TF, IO, ang, IO + 3, IO + 6);
}
