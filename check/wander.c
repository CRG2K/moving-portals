// Random walks around two mouths: where do they lead on average?
//
//   wander c1 Q1 c2 Q2 x walks seed        12 numbers for each mouth, 3 for the point
//
// In each step a walk moves to a random point on a sphere around its place. The radius is chosen so that the ball inside
// contains no rim. If the straight line to this point crosses a mouth, the walk goes on at the other mouth. It ends far away.
// The program prints the mean of all jumps from mouth to mouth on a walk that starts at x, and its standard error.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef double D;
static unsigned long s;
static D u(void) {
  unsigned long z = (s += 0x9E3779B97F4A7C15UL);
  z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9UL;
  z = (z ^ (z >> 27)) * 0x94D049BB133111EBUL;
  return ((z ^ (z >> 31)) >> 11) * 0x1p-53;
}
static D c[2][3], Q[2][9];
static void rel(int k, const D *x, D *y) {
  D d[3] = {x[0] - c[k][0], x[1] - c[k][1], x[2] - c[k][2]};
  for (int j = 0; j < 3; j++) y[j] = Q[k][j] * d[0] + Q[k][3 + j] * d[1] + Q[k][6 + j] * d[2];
}
static void lab(int k, const D *y, D *x) {
  for (int i = 0; i < 3; i++) x[i] = c[k][i] + Q[k][3 * i] * y[0] + Q[k][3 * i + 1] * y[1] + Q[k][3 * i + 2] * y[2];
}
static D to_rim(const D *y) { return hypot(hypot(y[0], y[1]) - 1, y[2]); }
static D to_disc(const D *y) { return hypot(fmax(hypot(y[0], y[1]) - 1, 0), y[2]); }
static D to_rims(const D *x) {
  D y[2][3];
  rel(0, x, y[0]), rel(1, x, y[1]);
  return fmin(to_rim(y[0]), to_rim(y[1]));
}
int main(int n, char **v) {
  for (int k = 0; k < 2; k++) for (int i = 0; i < 12; i++) (i < 3 ? c[k] : Q[k] - 3)[i] = atof(v[1 + 12 * k + i]);
  const D x0[3] = {atof(v[25]), atof(v[26]), atof(v[27])};
  const long walks = atol(v[28]);
  s = atol(v[29]) * 7919;
  D sum[3] = {0}, squares[3] = {0};
  for (long w = 0; w < walks; w++) {
    D x[3] = {x0[0], x0[1], x0[2]}, jumps[3] = {0};
    while (fabs(x[0]) + fabs(x[1]) + fabs(x[2]) < 1e3) {
      D y[3], z[3], most = to_rims(x), r = most;
      for (int k = 0; k < 2; k++) { // a ball that reaches through a mouth must not contain a rim there either
        rel(k, x, y);
        const D d = to_disc(y);
        if (d < most) lab(k ^ 1, y, z), r = fmin(r, fmax(d, to_rims(z)));
      }
      r = fmax(r, 1e-4); // lets the walk leave a rim. Ending walks at a rim would bias the mean
      const D q = 2 * u() - 1, f = 2 * M_PI * u(), h = sqrt(1 - q * q);
      D t[3] = {x[0] + r * h * cos(f), x[1] + r * h * sin(f), x[2] + r * q};
      for (int k = 0; k < 2; k++) {
        D a[3], b[3];
        rel(k, x, a), rel(k, t, b);
        if (a[2] * b[2] >= 0) continue;
        const D l = a[2] / (a[2] - b[2]);
        if (hypot(a[0] + l * (b[0] - a[0]), a[1] + l * (b[1] - a[1])) >= 1) continue;
        lab(k ^ 1, b, z);
        for (int i = 0; i < 3; i++) jumps[i] += z[i] - t[i], t[i] = z[i];
        break;
      }
      memcpy(x, t, sizeof x);
    }
    for (int i = 0; i < 3; i++) sum[i] += jumps[i], squares[i] += jumps[i] * jumps[i];
  }
  for (int i = 0; i < 3; i++) {
    const D mean = sum[i] / walks;
    printf("%.6f %.6f\n", mean, sqrt((squares[i] / walks - mean * mean) / walks));
  }
}
