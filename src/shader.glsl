#version 300 es
precision highp float;
precision highp int; // without this, phones may keep only 16 bits
// This program is built three times. SHADOW draws the shadows on a map of the floor. PLAIN draws the parts of the picture
// with nothing but walls. The third one draws the rest.
layout(location = 0) out vec4 O;
#ifndef SHADOW
layout(location = 1) out uint end;
flat in ivec2 span; // the things in this part of the picture: where they start in `list`, and how many
uniform highp usampler2D list;
uniform sampler2D dark;
#endif
uniform vec4 ink[2];
uniform int deep;
@@COMMON@@
#ifdef SHADOW
flat in ivec4 who; // the ball or rod, or -1 and -2 for the rings; the number of doors on the ray to the sun; the doors, a bit for each; where it starts
float far1(vec3 v, vec3 A, vec3 B) {
  vec3 e = B - A;
  float h = clamp(dot(v - A, e) / max(dot(e, e), 1e-9), 0., 1.);
  return length(v - A - h * e);
}
// The shadow of a single thing on the floor. The ray from the floor towards the sun continues through the doors in `who`,
// and the shadow depends on how close it passes to the thing. The darkest shadow stays on the map. who.w is -1 for the open
// floor, or the ring whose two surfaces have this part of the floor between them.
void main() {
  vec3 o = vec3((gl_FragCoord.xy / res * 2. - 1.) * room.xy, -room.z), d = sun;
  float t, f;
  if (bend != rest) {
    if (between(o) != who.w)
      discard;
    if (who.w >= 0) {
      o = through(who.w, o);
      d = Q[who.w ^ 1] * (d * Q[who.w]);
    }
  }
  for (int leg = 0;; leg++) {
    t = 50.;
    int via = firstDoor(o, d, t);
    if (leg == who.y)
      break;
    if (via != (who.z >> leg & 1))
      discard;
    o = through(via, o + t * d);
    d = Q[via ^ 1] * (d * Q[via]);
    o += d * 2e-4;
  }
  if (who.x < 0) {
    int g = -1 - who.x;
    float k = dot(d, Q[g][2]);
    if (abs(k) < .02)
      discard;
    f = dot(mouth[g] - o, Q[g][2]) / k;
    if (f < 0. || f > t + .1)
      discard;
    f = smoothstep(RIM * .5, RIM * 1.9, abs(length(o + f * d - mouth[g]) - 1.));
  } else {
    vec4 a = T(who.x, 0), e = T(who.x, 1);
    vec3 u = a.xyz - o, v = e.xyz - o;
    f = dot(u, d);
    vec3 p = o + f * d, r = e.xyz - a.xyz;
    if (f < 0. || f > t || !present(who.x, p, a.xyz + (e.w > .5 ? clamp(dot(p - a.xyz, r) / dot(r, r), 0., 1.) * r : vec3(0))))
      discard;
    u -= f * d;
    v -= dot(v, d) * d;
    f = e.w > .5 ? far1(vec3(0), u, v) : length(u);
    f = smoothstep(a.w * .6, a.w * 1.35, f);
  }
  O = vec4(mix(.45, 1., f));
}
#else
#ifndef PLAIN
// Finds the first ball or rod closer than t. Returns its index or -1.
int first(vec3 o, vec3 d, inout float t, inout vec3 n) {
  int hit = -1;
  for (int j = 0; j < span.y; j++) {
    int s = span.x + j, i = int(texelFetch(list, ivec2(s & 1023, s >> 10), 0).r);
    if (body(i, o, d, t, n))
      hit = i;
  }
  if (span.y < 0) // here the views through the doors are too small to sort, so we look at everything
    for (int j = 0; j < ng; j++) {
      // the bodies come in groups of eight, each with a sphere around it
      vec4 S = T(j, 4);
      vec3 u = o - S.xyz;
      float P = dot(u, d), H = P * P - dot(u, u) + S.w * S.w;
      if (H < 0. || -P + S.w < 0. || -P - S.w > t)
        continue;
      for (int i = 8 * j; i < min(nb, 8 * j + 8); i++)
        if (body(i, o, d, t, n))
          hit = i;
    }
  return hit;
}
#endif
float px;
float edge(float d) { return smoothstep(-px, px, d); }
float box(vec2 p, vec2 h) {
  vec2 q = abs(p) - h;
  return max(q.x, q.y);
}
// Draws the inner side of the walls, so the camera outside the room looks in
// through the near walls. Each wall has its own colour and a large figure.
vec3 wall(vec3 p, out vec3 n) {
  vec3 a = abs(p) / room, c;
  float m = max(a.x, max(a.y, a.z));
  vec3 e = room - abs(p);
  if (a.z == m) {
    n = vec3(0., 0., -sign(p.z));
    if (p.z < 0.) {
      c = vec3(.40, .33, .29);
      float r = length(p.xy);
      float k = abs(fract(r / .85) - .5) * .85;
      c = mix(c, vec3(.50, .42, .36), edge(k - .2125));
      c = mix(c, vec3(.33, .27, .24), edge(r - 2.98));
    } else {
      c = vec3(.80, .74, .63);
      float r = min(box(p.xy, vec2(.32, 2.1)), box(p.xy, vec2(2.1, .32)));
      c = mix(vec3(1.35, 1.25, 1.02), c, edge(r));
    }
  } else if (a.y == m) {
    n = vec3(0., -sign(p.y), 0.);
    if (p.y > 0.) {
      c = vec3(.075, .165, .185);
      float r = length(p.xz - vec2(-1.35, 1.75)) - .95;
      c = mix(vec3(.16, .31, .32), c, edge(r));
      c = mix(vec3(.105, .22, .235), c,
              edge(p.z + 2.2 + .5 * sin(p.x * 1.1 + .6)));
    } else {
      c = vec3(.34, .10, .19);
      vec2 q = vec2(abs(p.x) - 1.75, p.z);
      float r = q.y > .6 ? length(vec2(q.x, q.y - .6)) - .8 : abs(q.x) - .8;
      c = mix(vec3(.70, .33, .36), c, edge(r));
    }
  } else {
    n = vec3(-sign(p.x), 0., 0.);
    if (p.x < 0.) {
      c = vec3(.52, .19, .10);
      float r = p.z > -.3 ? length(vec2(p.y + 1.1, p.z + .3)) - .6
                          : abs(p.y + 1.1) - .6;
      c = mix(vec3(.20, .07, .06), c, edge(r));
    } else {
      c = vec3(.66, .43, .12);
      vec2 q = abs(vec2(p.y - .9, p.z + 2.45)) - vec2(.42);
      float r = box(q, vec2(.33));
      c = mix(vec3(.98, .80, .42), c, edge(r));
    }
  }
  float s = a.z == m ? min(e.x, e.y) : a.y == m ? min(e.x, e.z) : min(e.y, e.z);
  return c * (.55 + .45 * smoothstep(0., 1.6, s));
}
// Where the ray leaves the room, if that is beyond s
bool inner(vec3 o, vec3 d, float s, out float t) {
  vec3 iv = 1. / d, a = (-room - o) * iv, b = (room - o) * iv, far = max(a, b), near = min(a, b);
  t = min(far.x, min(far.y, far.z));
  return t > max(max(near.x, max(near.y, near.z)), s);
}
void main() {
  vec2 u = (gl_FragCoord.xy - mid) / foc;
  vec3 o = camP, d = normalize(camM * vec3(u, 1.)), c = vec3(0);
  vec3 veil = vec3(0);
  float run = 0., clear = 1., slip = 0.; // slip: how far behind the last door a leg starts
#ifndef PLAIN
  int lens = between(o); // the ring with the start of the leg between its two surfaces, or -1
#endif
  for (int bounce = 0; bounce < deep; bounce++) {
    float t = 1e5, an = 0., a2, f;
    int m = 0, hit = 0;
    vec3 n = vec3(0), nn, col = vec3(0);
    vec3 ro = o, rd = d; // the same ray in room coordinates
#ifndef PLAIN
    if (bend != rest) {
      // The ray can go in and out of the space between the two surfaces of a ring. The walls are looked for in every part.
      float s = -slip, tf;
      for (int i = 0; i < 5; i++) {
        ro = lens < 0 ? o : through(lens, o);
        rd = lens < 0 ? d : Q[lens ^ 1] * (d * Q[lens]);
        float f0 = surface(0, o, d, rest, s + 1e-5), f1 = surface(1, o, d, rest, s + 1e-5);
        int k = f1 > 0. && (f0 < 0. || f1 < f0) ? 1 : 0;
        float next = k == 1 ? f1 : f0;
        if (inner(ro, rd, s, tf) && (next < 0. || tf < next)) {
          t = tf;
          m = 1;
          break;
        }
        if (next < 0.)
          break;
        s = next;
        lens = lens < 0 ? k : -1;
      }
    } else
#endif
    {
      float tf;
      if (inner(o, d, -slip, tf)) {
        t = tf;
        m = 1;
      }
    }
#ifndef PLAIN
    for (int g = 0; g < 2; g++) {
      f = ring(g, o, d, nn, a2);
      if (f > 0. && f < t) {
        t = f;
        m = 3;
        hit = g;
        n = nn;
        an = a2;
      }
    }
    int which = first(o, d, t, n);
    vec3 hu = vec3(0);
    if (which >= 0) {
      m = 5;
      hu = T(which, 3).rgb;
    }
    float g = t;
    int via = firstDoor(o, d, g);
    if (via >= 0) {
      run += g;
      vec3 q = own(via, o + g * d), e = d * Q[via], N = bend.x * q - vec3(0., 0., bend.y);
      float rim = smoothstep(.82, 1., length(q.xy)), tint, turn = bend.x * rest.y - bend.y * rest.x;
      int w = via ^ 1, side = via;
      vec3 light = vec3(0.);
      if (abs(bend.x) < .02)
        tint = .3 * rim; // the ring glows into the opening
      else {
        // A curved opening is drawn as thin glass with the colour of the ring on whose side it bulges. Seen from the inside
        // it belongs to the other ring.
        if (dot(e, N) * turn > 0.)
          side = w;
        N = normalize(N);
        tint = max(.15 * rim, .07 + .55 * abs(bend.x) * pow(1. - abs(dot(e, N)), 2.2));
        light = vec3(.5 * abs(bend.x) * pow(max(0., dot(reflect(e, N), sun * Q[via])), 40.));
      }
      veil += clear * (tint * (ink[side].rgb * .8 + .12) + light);
      clear *= 1. - tint;
      lens = dot(e, N) * turn < 0. ? w : -1;
      o = mouth[w] + Q[w] * ((o + g * d - mouth[via]) * Q[via]);
      d = Q[w] * (d * Q[via]);
      slip = 2e-4;
      o += d * slip;
      c = vec3(.10, .15, .16);
      continue;
    }
#endif
    run += t;
    vec3 p = m < 2 ? ro + t * rd : o + t * d;
    px = run / foc * .75;
    if (m == 0)
      c = rd.z < 0. ? vec3(.20, .17, .15) * exp(-.07 * length((ro + rd * (-room.z - ro.z) / rd.z).xy)) : vec3(.03, .065, .075);
    else if (m == 1) {
      col = wall(p, n);
      float s = n.z > .5 ? textureLod(dark, p.xy / room.xy * .5 + .5, 0.).r : 1.;
      c = col *
          (.80 + .12 * n.z + .28 * max(0., dot(n, sun)) * s - .18 * (1. - s));
    }
#ifndef PLAIN
    else {
      vec3 e = d, up = vec3(0., 0., 1.), lamp = sun;
      if (m == 5) {
        // every body has one direction of light for all its copies
        lamp = T(which, 5).xyz;
        up = T(which, 6).xyz;
      } else {
        // the part of the ring beyond the door belongs to the other mouth
        if (amid(hit, p, bend, vec2(0., 1.))) {
          n = Q[hit ^ 1] * (n * Q[hit]);
          e = Q[hit ^ 1] * (e * Q[hit]);
          hit ^= 1;
        }
      }
      col = m == 3 ? ink[hit].rgb : hu;
      float hl = m == 3 ? ink[hit].a : 0.;
      c = col * (m == 3 ? .62 + .10 * n.z + .55 * max(0., dot(n, sun))
                        : .42 + .16 * dot(n, up) + .72 * max(0., dot(n, lamp)));
      vec3 h = reflect(e, n);
      c += .45 * pow(max(0., dot(h, normalize(lamp))), 28.);
      c += col * .18 * pow(1. - abs(dot(n, e)), 3.);
      if (which >= 0 && T(which, 3).a > 1.5)
        c = mix(c, vec3(.83, 1., .23), smoothstep(.25, .75, 1. - abs(dot(n, e))));
      if (m < 5) {
        if (abs(an) < .15)
          c = vec3(1., .96, .88);
        c = mix(c, vec3(.83, 1., .23), hl * smoothstep(.2, .7, 1. - abs(dot(n, e))));
      }
    }
#endif
    break;
  }
  end = floatBitsToUint(run);
  c = max(veil + clear * c, 0.);
  c *= .82;
  O = vec4(pow(c / (1. + .12 * c), vec3(.62)), 1.);
}
#endif
