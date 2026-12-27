uniform vec2 res, mid;
uniform float foc;
uniform vec3 camP, room;
uniform mat3 camM;
uniform vec3 mouth[2];
uniform mat3 Q[2];
uniform float kap;
uniform highp sampler2D things;
uniform int nb, ng;
#define T(i, k) texelFetch(things, ivec2(k, i), 0)
const float RIM = .065;
const vec3 sun = normalize(vec3(-.22, -.3, .93));
// mouth[k] is the centre of mouth k. In the axes of the mouth the door is the
// surface z = kap (|p|^2 - 1): a flat disc for kap = 0, otherwise a dome.
vec3 own(int k, vec3 x) { return (x - mouth[k]) * Q[k]; }
float side(int k, vec3 p) { return p.z - kap * (dot(p, p) - 1.); }
float door(int k, vec3 o, vec3 d) {
  vec3 q = own(k, o), e = d * Q[k];
  float a = kap * dot(e, e), b = 2. * kap * dot(q, e) - e.z,
        c = kap * (dot(q, q) - 1.) - q.z, D = b * b - 4. * a * c;
  if (D < 0.)
    return -1.;
  float h = -.5 * (b + (b < 0. ? -1. : 1.) * sqrt(D)), t = -1.;
  if (abs(h) > 1e-9) {
    float s = c / h;
    vec3 p = q + s * e;
    if (s > 3e-6 && dot(p, p) < 1.0001)
      t = s;
  }
  if (abs(a) > 1e-7) {
    float s = h / a;
    vec3 p = q + s * e;
    if (s > 3e-6 && dot(p, p) < 1. && (t < 0. || s < t))
      t = s;
  }
  return t;
}
float ring(int k, vec3 o, vec3 d, out vec3 n, out float an) {
  const float r = 1.;
  vec3 q = o - mouth[k];
  float B = dot(q, d), L = r + RIM, h = B * B - dot(q, q) + L * L;
  if (h < 0.)
    return -1.;
  h = sqrt(h);
  float t = max(-B - h, 0.), E = -B + h;
  if (E < 0.)
    return -1.;
  q = q * Q[k];
  vec3 e = d * Q[k];
  // only the part of the line within the flat washer around the ring
  if (abs(e.z) > 1e-5) {
    float u = (-RIM - q.z) / e.z, v = (RIM - q.z) / e.z;
    t = max(t, min(u, v));
    E = min(E, max(u, v));
  } else if (abs(q.z) > RIM)
    return -1.;
  if (t > E)
    return -1.;
  vec2 g = q.xy + t * e.xy, w = q.xy + E * e.xy;
  float m = clamp(t - dot(g, e.xy) / max(dot(e.xy, e.xy), 1e-9), t, E);
  if (max(length(g), length(w)) < r - RIM || length(q.xy + m * e.xy) > r + RIM)
    return -1.;
  for (int i = 0; i < 56; i++) {
    vec3 p = q + t * e;
    float l = length(p.xy);
    float D = length(vec2(l - r, p.z)) - RIM;
    if (D < .001) {
      vec2 u = p.xy / l;
      n = Q[k] * normalize(vec3(u * (l - r), p.z));
      an = atan(p.y, p.x);
      return max(t, 1e-5);
    }
    t += D * .95;
    if (t > E)
      break;
  }
  return -1.;
}
vec3 through(int k, vec3 x) {
  int w = k ^ 1;
  return mouth[w] + Q[w] * ((x - mouth[k]) * Q[k]);
}
float rod(vec3 o, vec3 d, vec3 A, vec3 B, float r, out float h1) {
  vec3 e = B - A, q = o - A;
  float ee = dot(e, e), ed = dot(e, d), eq = dot(e, q), dq = dot(d, q),
        qq = dot(q, q), a = ee - ed * ed, b = ee * dq - eq * ed,
        c = ee * qq - eq * eq - r * r * ee, h = b * b - a * c;
  h1 = 0.;
  if (h < 0.)
    return -1.;
  float t = (-b - sqrt(h)) / max(a, 1e-9), y = eq + t * ed;
  if (y > 0. && y < ee) {
    h1 = y / ee;
    return t;
  }
  h1 = y <= 0. ? 0. : 1.;
  q = o - (y <= 0. ? A : B);
  b = dot(d, q);
  c = dot(q, q) - r * r;
  h = b * b - c;
  return h > 0. ? -b - sqrt(h) : -1.;
}
// Finds the first door along the ray closer than t. Returns its mouth or -1 and
// updates t.
int firstDoor(vec3 o, vec3 d, inout float t) {
  int via = -1;
  for (int k = 0; k < 2; k++) {
    float f = door(k, o, d);
    if (f > 0. && f < t) {
      t = f;
      via = k;
    }
  }
  return via;
}
// Walks from x straight along v. The way continues through the doors. Returns the place where it ends, and turns `more`
// like the way itself.
vec3 walk(vec3 x, vec3 v, inout vec3 more) {
  for (int i = 0; i < 3; i++) {
    float l = length(v), t = l;
    if (l < 1e-5)
      break;
    vec3 d = v / l;
    int k = firstDoor(x, d, t);
    if (k < 0)
      break;
    x = through(k, x + (t + 2e-5) * d);
    v = Q[k ^ 1] * (v * (1. - (t + 2e-5) / l) * Q[k]);
    more = Q[k ^ 1] * (more * Q[k]);
  }
  return x + v;
}
// Tests whether the point p belongs to body i. Close to a door, a body is stored several times: at its own place, and
// where it is seen through each door. The way from p to the nearest point c of the axis, and from there along the axis to
// the origin of the body, passes through the doors like any other way. p belongs to this copy if the way ends at the real
// origin.
bool present(int i, vec3 p, vec3 c) {
  vec4 g = T(i, 2);
  if (g.w < .5)
    return true;
  vec3 back = T(i, 0).xyz - c, none = vec3(0), x = walk(p, c - p, back);
  return distance(walk(x, back, none), g.xyz) < 5e-3;
}
// Tests the ball or rod i. If the ray meets it closer than t, updates t and the normal n.
bool body(int i, vec3 o, vec3 d, inout float t, inout vec3 n) {
  vec4 a = T(i, 0), e = T(i, 1);
  float h1 = 0., f;
  vec3 C = a.xyz;
  if (e.w > .5) {
    f = rod(o, d, a.xyz, e.xyz, a.w, h1);
    C = mix(a.xyz, e.xyz, h1);
  } else {
    vec3 q = o - a.xyz;
    float B = dot(q, d), h = B * B - dot(q, q) + a.w * a.w;
    if (h < 0.)
      return false;
    f = -B - sqrt(h);
  }
  // a line continuing behind a door can start slightly inside a body
  if (f < -4e-4 || f > t || !present(i, o + f * d, C))
    return false;
  t = max(f, 0.);
  n = (o + f * d - C) / a.w;
  return true;
}
