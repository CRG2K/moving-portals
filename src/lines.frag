#version 300 es
precision highp float;
precision highp int; // without this, phones may keep only 16 bits
in vec2 q;
flat in float len, ra, rb, za, zb;
flat in vec4 A, B, col, more;
out vec4 O;
uniform int legs;
uniform int path[16];
uniform highp usampler2D ends;
@@COMMON@@
float erf(float x) {
  float y = x * x;
  return sign(x) * sqrt(1. - exp(-y * (1.2732395 + .147 * y) / (1. + .147 * y)));
}
// A ball of light moves from A to B. In every moment it adds to the line of sight what a round cloud of the width A.w to
// B.w would add. more.xy is the strength at both ends. The sum over the whole trail is the same however it is divided into
// pieces, so the pieces join without a seam. Only the part of the way passing by the line between 0 and `stop` counts.
float light(vec3 o, vec3 d, float stop) {
  vec3 a = A.xyz - o, e = B.xyz - A.xyz;
  float ta = dot(a, d), te = dot(e, d), lo = 0., hi = 1.;
  if (abs(te) < 1e-6) {
    if (ta < 0. || ta > stop)
      return 0.;
  } else {
    float u = -ta / te, v = (stop - ta) / te;
    lo = max(lo, min(u, v));
    hi = min(hi, max(u, v));
    if (hi <= lo)
      return 0.;
  }
  a -= ta * d;
  e -= te * d;
  float L = dot(e, e), s0 = L > 1e-12 ? -dot(a, e) / L : .5, s = clamp(s0, lo, hi), w = mix(A.w, B.w, s);
  vec3 h = a + s * e;
  if (dot(h, h) > 9. * w * w)
    return 0.;
  float f = sqrt(.5 * L) / w, sum = 0., D = more.y - more.x;
  if (f > 2.) {
    h = a + s0 * e;
    float u = f * (lo - s0), v = f * (hi - s0);
    sum = exp(-.5 * dot(h, h) / (w * w)) *
          ((more.x + D * s0) * .8862269 / f * (erf(v) - erf(u)) + D * .5 / (f * f) * (exp(-u * u) - exp(-v * v)));
  } else {
    // Gauss-Legendre quadrature
    const vec3 X = vec3(0, .5384693, .9061798), G = vec3(.5688889, .4786287, .2369269);
    for (int i = -2; i <= 2; i++) {
      int j = abs(i);
      float y = mix(lo, hi, .5 + .5 * float(sign(i)) * X[j]);
      h = a + y * e;
      sum += .5 * G[j] * (hi - lo) * (more.x + D * y) * exp(-.5 * dot(h, h) / (w * w));
    }
  }
  if (more.z > -2.) {
    // Close to a door: the straight way from the line of sight to the ball must end at the real
    // place of the ball. The ends can lie in the door itself, so they are left
    // out
    s = clamp(s, mix(lo, hi, .05), mix(lo, hi, .95));
    vec3 c = A.xyz + s * (B.xyz - A.xyz), p = o + (ta + s * te) * d, none = vec3(0), x = walk(p, c - p, none);
    if (distance(x, more.z < 0. ? c : through(int(more.z), c)) > 5e-3)
      return 0.;
  }
  return max(sum, 0.);
}
// Follows the line of sight through the doors in `path`, like the picture itself. `ends` holds the length of each line of
// sight, so a stroke is hidden by the same things as in the picture.
void main() {
  vec3 o = camP, d = normalize(camM * vec3((gl_FragCoord.xy - mid) / foc, 1.));
  float left = uintBitsToFloat(texelFetch(ends, ivec2(gl_FragCoord.xy), 0).r), t;
  for (int i = 0;; i++) {
    t = 1e5;
    int via = firstDoor(o, d, t);
    if (i == legs)
      break;
    if (via != path[i] || t > left)
      discard;
    o = through(via, o + t * d);
    d = Q[via ^ 1] * (d * Q[via]);
    o += d * 2e-4;
    left -= t;
  }
  t = min(t, left);
  if (col.a < 0.) {
    float a = 1. - exp(-light(o, d, t));
    if (a < .002)
      discard;
    // a little noise hides the steps of the 256 levels of brightness
    float z = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
    O = vec4(col.rgb * a + z, a);
    return;
  }
  float u = clamp(q.x / max(len, 1e-3), 0., 1.), D = length(vec2(q.x - u * len, q.y)) - mix(ra, rb, u),
        a = col.a * clamp(.5 - D, 0., 1.), s = u * za / (zb + u * (za - zb)), y = dot(mix(A.xyz, B.xyz, s) - o, d);
  if (a < .004 || y < 0. || y > t + .002)
    discard;
  O = vec4(col.rgb * a, a);
}
