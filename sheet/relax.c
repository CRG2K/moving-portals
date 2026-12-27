// Finds the shape of the sheet: springs along the edges keep the lengths, bending costs energy, a light pull opens the front.
// usage: relax stretch bend pull dt first next   reads the output of shapes.py, writes the places of every frame
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef float d;
static int I(void) { int x; if (scanf("%d", &x) != 1) exit(1); return x; }
static d F(void) { float x; if (scanf("%f", &x) != 1) exit(1); return x; }
int main(int c, char **v) {
  d ks = atof(v[1]), kb = atof(v[2]), pull = atof(v[3]), dt0 = atof(v[4]);
  int first = atoi(v[5]), next = atoi(v[6]);
  char name[32], kind[32];
  d *keep = 0; int kn = 0;
  while (scanf("%31s", name) == 1) {
    int n = I(), m = I(), s = I();
    d *p = malloc(12 * n), *w = calloc(n, 12), *f = malloc(12 * n);
    int *mx = malloc(4 * n), *my = malloc(4 * n), *pl = malloc(4 * n), *S = malloc(8 * s + 8);
    for (int i = 0; i < n; i++) { for (int k = 0; k < 3; k++) p[3 * i + k] = F(); mx[i] = I(); my[i] = I(); pl[i] = I(); }
    for (int i = 0; i < 2 * s; i++) S[i] = I();
    for (int q = 0; q < m; q++) {
      if (scanf("%31s", kind) != 1) return 1;
      d val = F(); int e = I(), b = I(), sym = I();
      int *E = malloc(8 * e), *B = malloc(16 * b); d *L = malloc(4 * e), *K = malloc(20 * b);
      for (int i = 0; i < e; i++) { E[2 * i] = I(); E[2 * i + 1] = I(); L[i] = F(); }
      for (int i = 0; i < b; i++) { for (int k = 0; k < 4; k++) B[4 * i + k] = I(); for (int k = 0; k < 5; k++) K[5 * i + k] = F(); }
      d gap = strcmp(kind, "glue") ? 0 : val * 3.75;
      if (!strcmp(kind, "turn") && q && keep) { memcpy(p, keep, 12 * n); memset(w, 0, 12 * n); free(keep); keep = 0; }
      int T = q ? next : first;
      d dt = strcmp(kind, "turn") ? dt0 : dt0 / 4;
      if (!strcmp(kind, "turn")) T *= 4;
      for (int t = 0; t < T; t++) {
        for (int i = 0; i < n; i++) { f[3 * i] = pl[i] == 9 ? 0 : pull * pl[i]; f[3 * i + 1] = f[3 * i + 2] = 0; }
        for (int i = 0; i < e; i++) {
          d *x = p + 3 * E[2 * i], *y = p + 3 * E[2 * i + 1], *fx = f + 3 * E[2 * i], *fy = f + 3 * E[2 * i + 1];
          d r0 = y[0] - x[0], r1 = y[1] - x[1], r2 = y[2] - x[2], l = sqrtf(r0 * r0 + r1 * r1 + r2 * r2) + 1e-9f, g = ks * (l - L[i]) / l;
          fx[0] += g * r0; fx[1] += g * r1; fx[2] += g * r2; fy[0] -= g * r0; fy[1] -= g * r1; fy[2] -= g * r2;
        }
        for (int i = 0; i < b; i++) {
          int *o = B + 4 * i; d *k = K + 5 * i;
          for (int a = 0; a < 3; a++) {
            d u = kb * k[4] * (k[0] * p[3 * o[0] + a] + k[1] * p[3 * o[1] + a] + k[2] * p[3 * o[2] + a] + k[3] * p[3 * o[3] + a]);
            for (int z = 0; z < 4; z++) f[3 * o[z] + a] -= u * k[z];
          }
        }
        for (int i = 0; i < s; i++) {
          d *x = p + 3 * S[2 * i], *y = p + 3 * S[2 * i + 1];
          d sg = i < s / 2 + 1 ? 1 : -1, r[3] = {y[0] - x[0] - gap * 1, y[1] - x[1], y[2] - x[2]};
          (void)sg;
          for (int a = 0; a < 3; a++) { f[3 * S[2 * i] + a] += .5f * ks * r[a]; f[3 * S[2 * i + 1] + a] -= .5f * ks * r[a]; }
        }
        for (int i = 0; i < 3 * n; i++) { w[i] = pl[i / 3] == 9 ? 0 : .998f * w[i] + dt * f[i]; p[i] += dt * w[i]; }
        if (t % 25 == 0) for (int z = 0; z <= sym; z++) {
          int *M = z ? my : mx;
          for (int r = 0; r < 2; r++) { d *u = r ? w : p;
            for (int i = 0; i < n; i++) { int j = M[i]; if (j < i) continue;
              for (int k = 0; k < 3; k++) { d g = k == z ? -1 : 1, h = (u[3 * i + k] + g * u[3 * j + k]) / 2; u[3 * i + k] = h; u[3 * j + k] = g * h; } } }
        }
      }
      if (strcmp(kind, "move") && strcmp(kind, "turn") && !strcmp(name, "glued")) { keep = malloc(12 * n); memcpy(keep, p, 12 * n); }
      d mxs = 0, sp = 0, av = 0; for (int i = 0; i < e; i++) { d l = 0; for (int k = 0; k < 3; k++) { d r = p[3 * E[2 * i] + k] - p[3 * E[2 * i + 1] + k]; l += r * r; } l = fabsf(sqrtf(l) / L[i] - 1); av += l; if (l > mxs) mxs = l; }
      for (int i = 0; i < 3 * n; i++) sp += w[i] * w[i];
      fprintf(stderr, "%s %.3f stretch mean %.3f max %.2f speed %.1e\n", kind, val, av / e, mxs, sqrtf(sp / n));
      printf("%s %.6f\n", kind, val); for (int i = 0; i < n; i++) printf("%.5f %.5f %.5f\n", p[3 * i], p[3 * i + 1], p[3 * i + 2]);
      free(E); free(B); free(L); free(K);
    }
  }
}
