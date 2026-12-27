#version 300 es
precision highp float;
layout(location = 0) in vec4 a;
layout(location = 1) in vec4 b;
layout(location = 2) in vec4 k;
layout(location = 3) in vec4 m;
uniform vec2 res, mid;
uniform float foc;
uniform vec3 camP;
uniform mat3 camM;
uniform mat3 turn;
uniform vec3 shift;
out vec2 q;
flat out float len, ra, rb, za, zb;
flat out vec4 A, B, col, more;
// Draws a rectangle around a stroke from a.xyz to b.xyz. turn and shift move it to its image as seen through a sequence of
// doors. There are two kinds of strokes. For k.a >= 0 it is a line with the radii a.w and b.w, in pixels at a distance of
// 8.7. For k.a < 0 it is a piece of a trail with the widths a.w and b.w in the room.
void main() {
  vec3 P = (turn * a.xyz + shift - camP) * camM, R = (turn * b.xyz + shift - camP) * camM;
  vec2 s = P.xy / P.z * foc, d = R.xy / R.z * foc - s;
  float thin = 1., r;
  len = length(d);
  d = len > 1e-3 ? d / len : vec2(0, -1);
  za = P.z;
  zb = R.z;
  if (k.a < 0.) {
    // where a trail changes the picture by less than half a level of brightness it is left out
    r = min(3., sqrt(2. * log(max(max(m.x, m.y) / .0018, 1.)))) * max(a.w / P.z, b.w / R.z) * foc + 1.;
    ra = rb = 0.;
  } else {
    // lines thinner than a pixel are drawn a pixel wide and fainter
    ra = a.w * min(8.7 / P.z, 2.);
    rb = b.w * min(8.7 / R.z, 2.);
    thin = min(1., max(ra, rb) / .5);
    ra /= thin;
    rb /= thin;
    r = max(ra, rb) + 1.5;
  }
  q = vec2(mix(-r, len + r, float(gl_VertexID >> 1)), mix(-r, r, float(gl_VertexID & 1)));
  A = a;
  B = b;
  col = vec4(k.rgb, k.a * thin);
  more = m;
  gl_Position = vec4((s + d * q.x + vec2(-d.y, d.x) * q.y + mid) * 2. / res - 1., 0., 1.);
  if (P.z < .1 || R.z < .1)
    gl_Position = vec4(3, 3, 0, 1);
}
