#version 300 es
precision highp float;
uniform sampler2D pic;
out vec4 O;
// Copies the picture to the screen and smooths the steps along edges. It finds the direction of an edge from the brightness
// of the neighbours and takes the mean along it (the method is called FXAA).
void main() {
  ivec2 n = textureSize(pic, 0);
  vec2 px = 1. / vec2(n), u = gl_FragCoord.xy * px;
  const vec3 grey = vec3(.299, .587, .114);
  vec3 c = texture(pic, u).rgb;
  float a = dot(texture(pic, u + vec2(-1, -1) * px).rgb, grey), b = dot(texture(pic, u + vec2(1, -1) * px).rgb, grey),
        e = dot(texture(pic, u + vec2(-1, 1) * px).rgb, grey), f = dot(texture(pic, u + px).rgb, grey), m = dot(c, grey),
        lo = min(m, min(min(a, b), min(e, f))), hi = max(m, max(max(a, b), max(e, f)));
  O = vec4(c, 1.);
  if (hi - lo < max(.03, hi * .08))
    return;
  vec2 d = vec2(e + f - a - b, a + e - b - f);
  d *= vec2(1, 1) / (min(abs(d.x), abs(d.y)) + max((a + b + e + f) * .03, .008));
  d = clamp(d, -8., 8.) * px;
  vec3 p = .5 * (texture(pic, u + d * (1. / 3. - .5)).rgb + texture(pic, u + d * (2. / 3. - .5)).rgb),
       q = p * .5 + .25 * (texture(pic, u - d * .5).rgb + texture(pic, u + d * .5).rgb);
  float g = dot(q, grey);
  O.rgb = g < lo || g > hi ? p : q;
}
