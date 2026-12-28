// The camera and the drawing. `view` holds everything the user can change about the picture.
//
// The camera stands in the room at `at`, with the axes R (right), U (up) and f (forwards), and circles around the point at the
// distance `dist` ahead of it. The horizon is level. The openings of the portals do not move the camera. Only the flight through
// a portal goes through them, and the camera can be tilted for a moment after that.
const View = (cv, W, shaders, fail) => {
  const { dot, cr, add, sc, mv, tv, turn, rel, lab } = Field,
    no = v => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]),
    unit = v => sc(v, 1 / (no(v) || 1));
  const HUE = [
    [1, 0.7, 0.05],
    [0.93, 0.9, 0.82],
    [0.95, 0.36, 0.45],
    [0.45, 0.85, 0.62],
    [0.62, 0.48, 1],
    [0.3, 0.75, 1]
  ];
  const view = {
    arrows: 1,
    many: 1,
    trail: 1,
    lens: 1,
    deep: 26,
    scale: 1,
    look: null,
    W
  };
  const cam = { at: [0, 0, 0], R: [1, 0, 0], U: [0, 0, 1], f: [0, 1, 0], dist: 8.7, ride: null, loose: false };
  view.cam = cam;
  view.HUE = HUE;
  // Camera.
  const HOME = 8.7,
    NEAR = 0.6, // smallest and largest distance from the point ahead
    FAR = 30,
    STEEP = 1.55, // largest angle up or down
    bound = (v, a, b) => Math.max(a, Math.min(b, v)),
    ahead = () => add(cam.at, cam.f, cam.dist);
  // The present direction as angles: around the vertical, down from the horizon, and the tilt of the horizon.
  const angles = () => {
    const yaw = Math.abs(cam.f[2]) > 0.9999 ? Math.atan2(cam.R[1], cam.R[0]) : Math.atan2(-cam.f[0], cam.f[1]),
      flat = [Math.cos(yaw), Math.sin(yaw), 0];
    return {
      yaw,
      pitch: Math.asin(bound(-cam.f[2], -1, 1)),
      roll: Math.atan2(dot(cr(flat, cam.R), cam.f), dot(flat, cam.R))
    };
  };
  // Puts the camera at the distance `dist` from the point c, looking at c, and never below the floor.
  const stand = (c, yaw, pitch, dist, roll = 0) => {
    dist = bound(dist, NEAR, FAR);
    pitch = Math.max(bound(pitch, -STEEP, STEEP), Math.asin(bound((0.15 - W.ROOM[2] - c[2]) / dist, -1, 1)));
    const p = Math.cos(pitch);
    cam.f = [-Math.sin(yaw) * p, Math.cos(yaw) * p, -Math.sin(pitch)];
    cam.R = [Math.cos(yaw), Math.sin(yaw), 0];
    if (roll) cam.R = mv(turn(cam.f, roll), cam.R);
    cam.U = cr(cam.R, cam.f);
    cam.dist = dist;
    cam.at = add(c, cam.f, -dist);
  };
  view.stand = stand;
  view.ahead = ahead;
  view.angles = angles;
  view.home = (yaw, pitch, zoom = 1, c = [0, 0, 0]) => stand(c, yaw, pitch, HOME * zoom);
  // Circles around the point ahead.
  view.turn = (dx, dy) => {
    if (view.plane) return;
    const { yaw, pitch, roll } = angles();
    stand(ahead(), yaw + dx, pitch + dy, cam.dist, roll);
  };
  // Changes the distance to the point ahead by the factor k.
  view.zoom = k => {
    if (view.plane) {
      view.lens = bound(view.lens / k, 1, 24);
      return;
    }
    const { yaw, pitch, roll } = angles();
    stand(ahead(), yaw, pitch, cam.dist * k, roll);
  };
  // Moves the point ahead across the screen, by the lengths x and y in the room. It stays in the room.
  view.pan = (x, y) => {
    const { yaw, pitch, roll } = angles(),
      c = add(add(ahead(), cam.R, x), cam.U, y);
    stand(c.map((v, i) => bound(v, -W.ROOM[i], W.ROOM[i])), yaw, pitch, cam.dist, roll);
  };
  // Turns the camera on the spot to the direction d.
  view.face = d => {
    const { roll } = angles();
    stand(add(cam.at, d, cam.dist), Math.atan2(-d[0], d[1]), Math.asin(bound(-d[2], -1, 1)), cam.dist, roll);
  };
  // Chooses the point ahead again, as close to the present one as the room allows, without moving the camera. Returns false if
  // the camera does not look into the room.
  view.settle = () => {
    let a = NEAR,
      b = FAR;
    for (let i = 0; i < 3; i++) {
      const [s, t] = [-1, 1].map(e => (e * W.ROOM[i] - cam.at[i]) / (cam.f[i] || 1e-9));
      a = Math.max(a, Math.min(s, t));
      b = Math.min(b, Math.max(s, t));
    }
    if (a < b) cam.dist = bound(cam.dist, a, b);
    return a < b;
  };
  // Moves the camera by d and through the openings on its way, which turn it.
  const fly = d => {
    const n = Math.max(1, Math.ceil(no(d) / 0.15));
    let e = sc(d, 1 / n),
      passed = false;
    for (let i = 0; i < n; i++) {
      const x = add(cam.at, e),
        w = W.cross(cam.at, x);
      cam.at = x;
      for (const k of w) {
        enter(k);
        e = W.passDir(k, e);
        passed = true;
      }
    }
    return passed;
  };
  view.fly = fly;
  const enter = k => {
    cam.at = W.pass(k, cam.at);
    cam.f = unit(W.passDir(k, cam.f));
    cam.R = W.passDir(k, cam.R);
    cam.R = unit(add(cam.R, cam.f, -dot(cam.R, cam.f)));
    cam.U = cr(cam.R, cam.f);
  };
  // Starts to follow the thing b at the distance `dist`.
  let place = null, // where the thing was in the last picture
    gap = null; // the way from the thing to the point ahead, which gets shorter and shorter
  const placeOf = b => W.along(W.out(b.x), b.x);
  view.ride = (b, dist) => {
    place = placeOf(b);
    cam.ride = b;
    cam.loose = false;
    cam.dist = dist;
    gap = add(ahead(), place, -1);
  };
  const follow = dt => {
    const { yaw, pitch, roll } = angles(),
      x = placeOf(cam.ride),
      jump = add(place, x, -1);
    // after a portal the thing is suddenly somewhere else, and the camera glides there
    if (no(jump) > 0.3 + 2 * dt * no(cam.ride.v)) gap = add(gap, jump);
    gap = sc(gap, Math.exp(-7 * dt));
    place = x;
    stand(add(x, gap), yaw, pitch, cam.dist, roll);
  };
  // `before` holds the mouths of the last picture during a flight: an opening can also pass over the camera.
  let before = null;
  view.newRoom = () => (before = null);
  view.heading = () => angles().yaw;
  // The flat view looks at the slice y = 0 straight from the front, from far away.
  let kept = null;
  view.flatten = on => {
    if (on == !!view.plane) return;
    if (on) {
      kept = { ...angles(), dist: cam.dist, lens: view.lens, c: ahead() };
      view.plane = true;
      cam.ride = null;
      // the whole room between the bars at the top and the bottom
      const [w, h] = size();
      view.lens *= (FAR * Math.min(w / (2 * W.ROOM[0] + 0.3), (h - 170) / (2 * W.ROOM[2] + 0.1))) / foc(w, h);
      stand([0, 0, 0], 0, 0, FAR);
    } else {
      view.plane = false;
      view.lens = kept.lens;
      stand(kept.c, kept.yaw, kept.pitch, kept.dist);
    }
  };
  view.camera = dt => {
    if (view.plane) {
      const c = ahead();
      stand([c[0], 0, c[2]], 0, 0, FAR);
      return;
    }
    if (cam.loose) {
      if (before) for (const k of W.cross(cam.at, cam.at, before)) enter(k);
      before = W.mouths.map(g => ({ ...g, c: g.c.slice(), Q: g.Q.slice() }));
    } else before = null;
    if (cam.ride) follow(dt);
    // the horizon becomes level again
    const { yaw, pitch, roll } = angles();
    if (roll && !cam.loose) stand(ahead(), yaw, pitch, cam.dist, Math.abs(roll) > 1e-4 ? roll * Math.exp(-3 * dt) : 0);
  };
  // The camera in the coordinates of the present doors, for the drawing. `cam` is given in room coordinates.
  let eye = cam;
  const setEye = () => {
    const w = W.into(cam.at);
    eye = w.length
      ? { at: W.along(w, cam.at), R: passAll(w, cam.R), U: passAll(w, cam.U), f: passAll(w, cam.f) }
      : cam;
  };
  // Screen. `inset` is the part of the screen covered by panels: the picture is
  // centred in the rest. `up` and `side` shift it further, to keep a chosen thing in sight.
  const size = () => [cv.clientWidth, cv.clientHeight],
    inset = { right: 0, bottom: 0, up: 0, side: 0, r: 0, b: 0, u: 0, s: 0 };
  view.inset = inset;
  const foc = (w, h) => Math.min(w * 1.85, h * 1.35) * view.lens,
    middle = () => {
      const [w, h] = size();
      return [(w - inset.r) / 2 + inset.s, (h - inset.b) / 2 + inset.u];
    };
  view.foc = () => foc(...size());
  view.size = size;
  view.middle = middle;
  view.ray = (X, Y) => {
    const k = foc(...size()),
      [mx, my] = middle(),
      p = (X - mx) / k,
      q = (my - Y) / k;
    return [cam.at, unit([0, 1, 2].map(i => cam.R[i] * p + cam.U[i] * q + cam.f[i]))];
  };
  view.toScreen = x => {
    const k = foc(...size()),
      [mx, my] = middle(),
      v = add(x, cam.at, -1),
      z = dot(v, cam.f);
    return [mx + (k * dot(v, cam.R)) / z, my - (k * dot(v, cam.U)) / z, z];
  };
  // WebGL.
  const MAXT = 512,
    MAXL = 4000,
    WIDE = 7, // values of four numbers for each body
    DATA = new Float32Array(16 * MAXL),
    TH = new Float32Array(4 * WIDE * MAXT);
  let gl,
    full,
    plain,
    dusk,
    line,
    post,
    buf,
    vao,
    tex,
    fbo,
    pic,
    ends,
    dark,
    darkFbo,
    list,
    cells,
    cellBuf,
    shades,
    shadeBuf;
  const SHADE = new Float32Array(8 * 4096),
    WHO = new Int32Array(SHADE.buffer);
  const CELL = 32, // the size of a part of the picture in pixels
    DARK = 768, // the size of the map of the shadows
    LIST = 64; // rows of 1024 numbers for the things in the parts
  const program = (v, f) => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f]
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      console.error(gl.getProgramInfoLog(p));
      fail('This browser could not start the 3D graphics. Please try another browser.');
    }
    const L = {};
    return { p, u: n => (L[n] ??= gl.getUniformLocation(p, n)) };
  };
  view.start = () => {
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) {
      fail('This browser cannot draw the room, because it does not support WebGL 2. Please try another browser.');
      return false;
    }
    const whole =
      '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
    const make = (v, d) => program(v, shaders.scene.replace('\n', '\n#define ' + d + '\n')),
      part = `#version 300 es
layout(location = 0) in ivec4 cell;uniform vec2 res;flat out ivec2 span;
void main(){vec2 p=min(vec2(cell.xy+ivec2(gl_VertexID&1,gl_VertexID>>1))*${CELL}.,res);span=cell.zw;gl_Position=vec4(p/res*2.-1.,0.,1.);}`;
    full = make(part, 'FULL');
    plain = make(part, 'PLAIN');
    dusk = make(
      `#version 300 es
layout(location = 0) in vec4 box;layout(location = 1) in ivec4 what;flat out ivec4 who;
void main(){who=what;gl_Position=vec4(mix(box.xy,box.zw,vec2(gl_VertexID&1,gl_VertexID>>1)),0.,1.);}`,
      'SHADOW'
    );
    shades = gl.createVertexArray();
    gl.bindVertexArray(shades);
    shadeBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, shadeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, SHADE.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribIPointer(1, 4, gl.INT, 32, 16);
    gl.vertexAttribDivisor(1, 1);
    line = program(shaders.lineV, shaders.lineF);
    post = program(whole, shaders.post);
    fbo = pic = ends = null;
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, WIDE, MAXT);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    list = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, list);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16UI, 1024, LIST);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    dark = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, dark);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, DARK, DARK);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    darkFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, darkFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, dark, 0);
    cells = gl.createVertexArray();
    gl.bindVertexArray(cells);
    cellBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cellBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, DATA.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, 16 * i);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  };
  view.lost = () => gl.isContextLost();
  // Two textures of the size of the picture: the colours, and the length of each line of sight.
  const canvases = (X, Y) => {
    for (const t of [pic, ends]) if (t) gl.deleteTexture(t);
    fbo ??= gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    [pic, ends] = [gl.RGBA8, gl.R32UI].map((f, i) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, f, X, Y);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, p, i ? gl.NEAREST : gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      return t;
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  };
  // The straight way from a to b: where it passes through the door k, as a fraction of its length, or -1. A way beginning or
  // ending in the door itself does not pass. The door is a part of the sphere sin (|p|^2 - 1) = 2 cos p_z through the ring,
  // where sin and cos belong to its angle: a flat disc at the angle 0 and a half-sphere at PI / 2.
  const pierce = (k, a, b, angle = W.cut) => {
    const q = rel(W.mouths[k], a),
      e = add(rel(W.mouths[k], b), q, -1),
      [S, C] = [Math.sin(angle), Math.cos(angle)],
      A = S * dot(e, e),
      B = S * dot(q, e) - C * e[2],
      D0 = S * (dot(q, q) - 1) - 2 * C * q[2],
      D = B * B - A * D0;
    if (D < 0) return -1;
    const h = -B - (B < 0 ? -1 : 1) * Math.sqrt(D),
      tiny = 1e-5 / (no(e) || 1);
    let f = -1;
    for (const s of [Math.abs(h) > 1e-12 ? D0 / h : -1, Math.abs(A) > 1e-9 ? h / A : -1]) {
      const p = add(q, e, s);
      // the other part of the sphere belongs to the opposite angle
      if (s > tiny && s < 1 - tiny && 2 * p[2] * S + (dot(p, p) - 1) * C < 0 && (f < 0 || s < f)) f = s;
    }
    return f;
  };
  // The doors on the straight way from a to b
  const doorsOn = (a, b) => {
    const w = [];
    for (let i = 0; i < 4; i++) {
      const [f, g] = [pierce(0, a, b), pierce(1, a, b)],
        k = g >= 0 && (f < 0 || g < f) ? 1 : 0,
        s = k ? g : f;
      if (s < 0) break;
      a = W.pass(k, add(a, add(b, a, -1), s));
      b = W.pass(k, b);
      w.push(k);
    }
    return w;
  };
  const passAll = (w, u) => w.reduce((u, k) => W.passDir(k, u), u),
    back = w => w.map(k => k ^ 1).reverse();
  // Tests whether anything within the distance r from the way from a to b can touch the door k.
  const touches = (k, a, b, r) => {
    const p = rel(W.mouths[k], sc(add(a, b), 0.5)),
      R = no(add(b, a, -1)) / 2 + r,
      top = -Math.tan(W.cut / 2), // the middle of the door
      z = Math.max(0, Math.min(0, top) - p[2], p[2] - Math.max(0, top));
    return Math.hypot(Math.max(0, Math.hypot(p[0], p[1]) - 1), z) < R;
  };
  let nl = 0;
  const put = (a, ra, b, rb, c, al, m) => {
    if (nl < MAXL)
      DATA.set([a[0], a[1], a[2], ra, b[0], b[1], b[2], rb, c[0], c[1], c[2], al, m[0], m[1], m[2], 0], 16 * nl++);
  };
  const PLAIN = [0, 0, 0];
  // A line. The part beyond a door comes out of the other mouth.
  const stroke = (a, ra, b, rb, c, al) => {
    for (let k = 0; k < 2; k++) {
      const f = pierce(k, a, b);
      if (f < 0) continue;
      const y = add(a, add(b, a, -1), f),
        r = ra + (rb - ra) * f;
      put(a, ra, y, r, c, al, PLAIN);
      put(W.pass(k, y), r, W.pass(k, b), rb, c, al, PLAIN);
      return;
    }
    put(a, ra, b, rb, c, al, PLAIN);
  };
  // Arrows show the acceleration of a ball at rest in the room, at places X in room coordinates. In a rotating view, that of a
  // ball rotating with the camera.
  const felt = X => {
    const Q = W.fieldsAt(X, W.fieldCut);
    if (!W.frame) return Q.map(q => q.g);
    const o = [0, 0, W.mouths[0].rate.orbit * W.speed];
    return Q.map((q, i) => {
      const v = cr(o, X[i]);
      return add(add(q.g, cr(v, q.w), 2), cr(o, v), -1);
    });
  };
  let pins = [],
    pinKey = '',
    turnNo = 0;
  view.wake = () => (pinKey = '');
  view.pins = () => pins;
  // The arrows stand on an upright sheet across the line of sight.
  const setPins = () => {
    const [w, h] = size(),
      k = foc(w, h),
      D = Math.max(2.2, Math.min(cam.dist, 12)),
      pit = Math.asin(Math.max(-1, Math.min(1, -cam.f[2]))),
      a = view.heading(),
      key = [
        w,
        h,
        view.many,
        view.lens,
        a.toFixed(3),
        pit.toFixed(2),
        ...cam.at.map(v => v.toFixed(2)),
        D.toFixed(2)
      ].join();
    if (key == pinKey) return;
    pinKey = key;
    const hx = Math.min(5, (w / 2 / k) * D + 0.1),
      hz = Math.min(5, (((h / 2 / k) * D) / Math.max(0.55, Math.cos(pit))) * 1.02),
      step = Math.sqrt((4 * hx * hz) / (190 * view.many)),
      nz = Math.floor((2 * hz) / step / 0.9),
      nx = Math.max(3, Math.floor((2 * hx) / step)),
      out = [],
      R = [Math.cos(a), Math.sin(a), 0],
      lean = Math.sign(pit) * (Math.abs(pit) > 0.6 ? Math.min(1, (Math.abs(pit) - 0.6) / 0.5) * Math.abs(pit) : 0),
      // tilt the sheet towards the camera for views from above
      up = [-Math.sin(a) * Math.sin(lean), Math.cos(a) * Math.sin(lean), Math.cos(lean)],
      c = add(cam.at, cam.f, D);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const s = (i - (nx - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * step,
          z = ((nz - 1) / 2 - j) * step * 0.9 + 0.12,
          x = add(add(c, R, s), up, z);
        if (x.every((v, d) => Math.abs(v) < W.ROOM[d] - 0.1)) out.push({ x, g: null, s: null });
      }
    pins.forEach((p, i) => {
      if (out[i]) out[i].s = p.s;
    });
    pins = out;
  };
  const arrows = (dt, px) => {
    if (!view.arrows) return;
    setPins();
    // close to the camera the arrows are shorter
    const near1 = Math.max(0.3, Math.min(1.1, Math.max(2.2, cam.dist) / HOME)),
      // every arrow is brought up to date about 30 times a second
      part = W.still || view.paused ? 6 : dt < 0.012 ? 4 : 2,
      lens = foc(...size()) / Math.max(2.2, cam.dist),
      e = 1 - Math.exp(-dt / 0.09);
    turnNo++;
    const due = pins.filter((p, i) => !p.g || i % part == turnNo % part);
    felt(due.map(p => p.x)).forEach((g, i) => {
      // a value that cannot be drawn is left out, and the arrow keeps its last one
      const n = no(g),
        p = due[i];
      if (n < 1e9) p.g = n > 60 ? sc(g, 60 / n) : g;
      else p.g ||= W.G.slice();
    });
    pins.forEach(p => {
      if (!p.s || !(no(p.s) < 1e9)) p.s = p.g.slice();
      for (let d = 0; d < 3; d++) p.s[d] += (p.g[d] - p.s[d]) * e;
      const m = no(p.s);
      const L = (0.85 * near1 * view.arrows * m) / (m + 6.5),
        near = Math.min(
          ...W.mouths.map(g => {
            const q = rel(g, p.x);
            return Math.hypot(Math.hypot(q[0], q[1]) - 1, q[2]);
          })
        ),
        al = Math.max(0, Math.min(1, (near - 0.1) / 0.12));
      if (!al) return;
      // where there is no pull, a dot marks the place. With a growing pull it turns into an arrow
      const show = Math.max(0, Math.min(1, (L * lens - 3) / 7));
      const w = W.into(p.x),
        x = W.along(w, p.x);
      if (show < 1) stroke(x, 1.5 * px, x, 1.5 * px, [1, 0.93, 0.8], 0.42 * al * (1 - show));
      if (!show) return;
      const hot = Math.max(0, Math.min(1, Math.log2(m / 4.2) / 2.1)),
        c = [1, 0.93 - 0.55 * hot, 0.8 - 0.62 * hot],
        u = passAll(w, sc(p.s, 1 / (m || 1))),
        h = Math.min(0.09 * near1, L * 0.5),
        o = al * show * (0.42 + 0.45 * hot),
        size = (0.4 + 0.6 * Math.min(1, L / 0.2 / near1)) * Math.max(0.6, near1);
      stroke(x, 0.65 * px, add(x, u, L - h), 0.65 * px, c, o);
      // the head starts behind the door if the shaft goes through one
      const v = doorsOn(x, add(x, u, L - h)),
        [y, z] = [L - h, L].map(l => W.along(v, add(x, u, l)));
      stroke(y, 2.3 * size * px, z, 0.2 * px, c, o);
    });
  };
  // A trail is thin smoke of the colour of the ball. The ball gives off the same amount on every centimetre of its way, less
  // when it is fast. The smoke stays where it is in space and fades.
  const trails = () => {
    if (!view.trail) return;
    for (const b of W.balls) {
      if ((b.part && !b.lead) || b === cam.ride) continue;
      const L = b.trail.filter(p => p.t < W.t - 1e-6),
        last = b.trail[L.length],
        c = HUE[b.hue].map(q => 1.6 * (0.35 + 0.65 * q)),
        life = b.tail * view.trail,
        left = p => Math.max(0, 1 - (W.t - p.t) / life),
        wide = p => 0.52 * b.r * (0.4 + 0.6 * left(p));
      // the doors passed since the last mark
      L.push({ x: b.x, t: W.t, v: no(b.v), w: last ? tidy([...last.w, ...b.pend]) : b.pend });
      for (let i = 1; i < L.length; i++) {
        const p = L[i - 1],
          q = L[i];
        if (!left(q)) continue;
        // the way between the marks in straight pieces, divided at the doors
        const P = [];
        let x = p.x;
        q.w.forEach((k, j) => {
          let y = q.x;
          for (let l = q.w.length - 1; l >= j; l--) y = W.pass(q.w[l] ^ 1, y);
          const z = inside(k, x, y);
          P.push([x, z]);
          x = W.pass(k, z);
        });
        const k = [0, 1].find(k => pierce(k, x, q.x) >= 0);
        if (k == null) P.push([x, q.x]);
        else {
          // the straight way would go through a door, the real one goes around the ring
          const z = around(k, x, q.x);
          P.push([x, z], [z, q.x]);
        }
        const len = P.map(([x, y]) => no(add(y, x, -1))),
          all = len.reduce((s, l) => s + l, 0);
        if (all < 1e-4) continue;
        const s = q.s ? q.s - p.s : all, // length of the way when the ball went it
          f = p => 0.42 * b.size * left(p) ** 1.5 * Math.min(1, Math.sqrt(4 / Math.max(p.v, 0.1))),
          [w0, w1, g0, g1] = [wide(p), wide(q), f(p), f(q)],
          at = (a, b, u) => a + (b - a) * u;
        let u = 0;
        P.forEach(([x, y], j) => {
          const u1 = u + len[j] / all,
            [ra, rb] = [at(w0, w1, u), at(w0, w1, u1)],
            g = (s * (u1 - u)) / 2.5066,
            m = [(g * at(g0, g1, u)) / ra, (g * at(g0, g1, u1)) / rb],
            near = [0, 1].filter(k => touches(k, x, y, 3 * Math.max(ra, rb)));
          u = u1;
          if (len[j] < 5e-4 || Math.max(...m) < 0.0018) return; // too short or too faint to be seen
          put(x, ra, y, rb, c, -1, [...m, near.length ? -1 : -3]);
          // the smoke reaching through a door
          for (const k of near) put(W.pass(k, x), ra, W.pass(k, y), rb, c, -1, [...m, k ^ 1]);
        });
      }
    }
  };
  // The place where the way from x to y goes through the opening k.
  const inside = (k, x, y) => {
    const f = pierce(k, x, y);
    if (f >= 0) return add(x, add(y, x, -1), f);
    const G = W.mouths[k],
      [p, q] = [rel(G, x), rel(G, y)],
      u = Math.max(0, Math.min(1, p[2] / (p[2] - q[2] || 1))),
      z = add(p, add(q, p, -1), u),
      r = Math.hypot(z[0], z[1]),
      m = Math.min(1, 0.98 / r);
    return lab(G, [z[0] * m, z[1] * m, height(r * m)]);
  };
  // Height of the door above the middle of its ring, at the distance r from the axis
  const height = r => {
    const [S, C] = [Math.sin(W.cut), Math.cos(W.cut)],
      e = r * r - 1;
    return e ? (S * e) / (C + Math.sqrt(Math.max(0, C * C - S * S * e))) : 0;
  };
  const around = (k, x, y) => {
    const G = W.mouths[k],
      z = rel(G, add(x, add(y, x, -1), pierce(k, x, y))),
      r = Math.hypot(z[0], z[1]) || 1;
    return lab(G, [(z[0] * 1.1) / r, (z[1] * 1.1) / r, 0]);
  };
  const tidy = w => {
    const o = [];
    for (const k of w) o.length && o.at(-1) == (k ^ 1) ? o.pop() : o.push(k);
    return o;
  };
  // Lists the images of the room visible through the doors. Each image has a path, the doors crossed by the line of
  // sight, and a box on the screen containing the last door of the path. Images smaller than 3 pixels are left out.
  // `rest` holds the boxes of the views left out.
  const placed = V => {
    V.shift = W.seen(V.path, [0, 0, 0]);
    V.turn = [0, 1, 2].flatMap(i =>
      add(
        W.seen(
          V.path,
          [0, 1, 2].map(j => (i == j ? 1 : 0))
        ),
        V.shift,
        -1
      )
    );
    return V;
  };
  // the rings in 16 pieces each
  let bits = [];
  const divide = () => {
    bits = W.mouths.flatMap(G =>
      Array.from({ length: 16 }, (_, i) => lab(G, [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8), 0]))
    );
  };
  // Lists the shadows on the floor: for every thing, directly and as the sun shines on it through one or two doors, a box
  // around its shadow. Returns how many there are. The floor is given in room coordinates. Where it lies between the two
  // surfaces of a ring, the way to the sun starts at the other ring.
  const shadows = n => {
    let m = 0;
    const [X, Y, Z] = W.ROOM,
      kx = SUN[0] / SUN[2],
      ky = SUN[1] / SUN[2],
      wide = 1 / SUN[2],
      box = [0, 0, 0, 0];
    const drop = (V, x, y, z, r) => {
      const { turn: M, shift: S } = V,
        h = M[2] * x + M[5] * y + M[8] * z + S[2] + Z,
        a = M[0] * x + M[3] * y + M[6] * z + S[0] - kx * h,
        b = M[1] * x + M[4] * y + M[7] * z + S[1] - ky * h,
        q = r * wide + 0.02;
      if (h < -r) return false;
      box[0] = Math.min(box[0], a - q);
      box[1] = Math.min(box[1], b - q);
      box[2] = Math.max(box[2], a + q);
      box[3] = Math.max(box[3], b + q);
      return true;
    };
    const lay = (V, i) => {
      const L = V.lit,
        x0 = Math.max(box[0], L[0]),
        y0 = Math.max(box[1], L[1]),
        x1 = Math.min(box[2], L[2]),
        y1 = Math.min(box[3], L[3]);
      if (x0 >= x1 || y0 >= y1 || m == 4096) return;
      SHADE.set([x0 / X, y0 / Y, x1 / X, y1 / Y], 8 * m);
      WHO[8 * m + 4] = i;
      WHO[8 * m + 5] = V.doors.length;
      WHO[8 * m + 6] = V.doors.reduce((s, k, j) => s + (k << j), 0);
      WHO[8 * m + 7] = V.start;
      m++;
    };
    const open = () => {
      box[0] = box[1] = 1e9;
      box[2] = box[3] = -1e9;
    };
    // the parts of the floor from where the sun is seen through the same doors
    const bent = W.cut != W.fieldCut,
      parts = [{ start: -1, doors: [], path: [], lit: [-X, -Y, X, Y] }];
    if (bent)
      W.mouths.forEach(({ c }, k) => {
        if (Math.abs(c[2] + Z) < 1)
          parts.push({
            start: k,
            doors: [],
            path: [k],
            lit: [Math.max(-X, c[0] - 1), Math.max(-Y, c[1] - 1), Math.min(X, c[0] + 1), Math.min(Y, c[1] + 1)]
          });
      });
    for (const V of parts) {
      placed(V);
      if (V.lit[0] >= V.lit[2] || V.lit[1] >= V.lit[3]) continue;
      if (V.doors.length < (bent ? 4 : 2))
        for (const k of [0, 1]) {
          const path = [...V.path, k];
          if (tidy(path).length > 2) continue;
          open();
          if (!drop(V, ...W.mouths[k].c, 1.05)) continue;
          parts.push({
            start: V.start,
            doors: [...V.doors, k],
            path,
            lit: V.lit.map((l, i) => (i < 2 ? Math.max(l, box[i]) : Math.min(l, box[i])))
          });
        }
      bits.forEach((p, i) => {
        open();
        if (drop(V, p[0], p[1], p[2], 0.33)) lay(V, i < 16 ? -1 : -2);
      });
      for (let i = 0; i < n; i++) {
        const o = 4 * WIDE * i,
          r = 1.4 * TH[o + 3];
        open();
        let on = drop(V, TH[o], TH[o + 1], TH[o + 2], r);
        if (TH[o + 7] > 0.5) on = drop(V, TH[o + 4], TH[o + 5], TH[o + 6], r) || on;
        if (on) lay(V, i);
      }
    }
    return m;
  };
  const images = (X, Y, mid) => {
    const k = foc(X, Y),
      list = [{ path: [], box: [0, 0, X, Y] }],
      rest = [],
      points = [];
    for (let i = 0; i < 16; i++)
      for (const r of [1, 0.94, 0.7, 0.35, 0])
        points.push([r * Math.cos((i * Math.PI) / 8), r * Math.sin((i * Math.PI) / 8), height(r)]);
    for (let i = 0; i < list.length; i++) {
      const { path, box, turn: M, shift: S } = placed(list[i]);
      if (list.length >= 24 || path.length > Math.min(14, view.deep - 1)) {
        rest.push(box);
        continue;
      }
      for (let m = 0; m < 2; m++) {
        const b = [1e9, 1e9, -1e9, -1e9];
        let behind = 0;
        for (const p of points) {
          const [a, b0, c] = lab(W.mouths[m], p),
            v = [
              M[0] * a + M[3] * b0 + M[6] * c + S[0] - eye.at[0],
              M[1] * a + M[4] * b0 + M[7] * c + S[1] - eye.at[1],
              M[2] * a + M[5] * b0 + M[8] * c + S[2] - eye.at[2]
            ],
            z = dot(v, eye.f);
          if (z < 0.1) {
            behind++;
            continue;
          }
          const x = mid[0] + (k * dot(v, eye.R)) / z,
            y = mid[1] + (k * dot(v, eye.U)) / z;
          b[0] = Math.min(b[0], x);
          b[1] = Math.min(b[1], y);
          b[2] = Math.max(b[2], x);
          b[3] = Math.max(b[3], y);
        }
        if (behind == points.length) continue;
        const margin = 2 + 0.05 * Math.max(b[2] - b[0], b[3] - b[1]),
          cut = behind
            ? box
            : [
                Math.max(box[0], Math.floor(b[0] - margin)),
                Math.max(box[1], Math.floor(b[1] - margin)),
                Math.min(box[2], Math.ceil(b[2] + margin)),
                Math.min(box[3], Math.ceil(b[3] + margin))
              ];
        if (cut[2] - cut[0] > 6 && cut[3] - cut[1] > 6) list.push({ path: [...path, m], box: cut });
        else if (cut[2] > cut[0] && cut[3] > cut[1]) rest.push(cut);
      }
    }
    return [list, rest];
  };
  // Sorts the things into the parts of the picture where they can be seen, directly or through doors. Fills CELLS with four
  // numbers for each part: its place, where its things start in ITEMS, and how many there are. -1 stands for all things. The
  // parts with nothing but walls come last.
  let CELLS = new Int32Array(0),
    pairs = new Int32Array(1 << 15),
    count = new Int32Array(0),
    stamp = new Int32Array(0);
  const ITEMS = new Uint16Array(1024 * LIST);
  const sort = (X, Y, mid, views, rest, n) => {
    const nx = Math.ceil(X / CELL),
      ny = Math.ceil(Y / CELL),
      all = nx * ny,
      f = foc(X, Y),
      box = [0, 0, 0, 0];
    if (count.length != all) {
      count = new Int32Array(all);
      stamp = new Int32Array(all);
      CELLS = new Int32Array(4 * all);
    }
    // count: 0 for walls only, 1 for a ring or a door, above that the number of things and one, -1 for everything
    count.fill(0);
    stamp.fill(-1);
    let np = 0;
    const cover = (x0, y0, x1, y1, i) => {
      const a = Math.max(0, Math.floor(x0 / CELL)),
        b = Math.min(nx - 1, Math.floor(x1 / CELL)),
        d = Math.min(ny - 1, Math.floor(y1 / CELL));
      for (let y = Math.max(0, Math.floor(y0 / CELL)); y <= d; y++)
        for (let q = y * nx + a, e = y * nx + b; q <= e; q++) {
          if (i < 0) {
            if (!count[q]) count[q] = 1;
          } else if (stamp[q] != i) {
            stamp[q] = i;
            count[q] = count[q] ? count[q] + 1 : 2;
            if (np + 2 > pairs.length) {
              const p = new Int32Array(2 * pairs.length);
              p.set(pairs);
              pairs = p;
            }
            pairs[np++] = q;
            pairs[np++] = i;
          }
        }
    };
    // the box around the ball with the centre x and the radius r in the view V, added to `box`
    const { R, U, f: F, at } = eye;
    const span = (V, x, y, z, r) => {
      const { turn: M, shift: S } = V,
        a = M[0] * x + M[3] * y + M[6] * z + S[0] - at[0],
        b = M[1] * x + M[4] * y + M[7] * z + S[1] - at[1],
        c = M[2] * x + M[5] * y + M[8] * z + S[2] - at[2],
        h = a * F[0] + b * F[1] + c * F[2];
      if (h < -r) return;
      for (let e = 0; e < 2; e++) {
        const A = e ? U : R,
          u = a * A[0] + b * A[1] + c * A[2],
          l = u * u + h * h - r * r;
        let lo = -1e9,
          hi = 1e9;
        // the two lines from the eye touching the circle
        if (l > 1e-4) {
          const s = Math.sqrt(l),
            p = h * s - u * r,
            q = h * s + u * r;
          if (p > 1e-4) hi = mid[e] + (f * (u * s + h * r)) / p + 2;
          if (q > 1e-4) lo = mid[e] + (f * (u * s - h * r)) / q - 2;
        }
        if (lo < box[e]) box[e] = lo;
        if (hi > box[e + 2]) box[e + 2] = hi;
      }
    };
    const inView = (V, i) => {
      const B = V.box,
        x0 = Math.max(box[0], B[0]),
        y0 = Math.max(box[1], B[1]),
        x1 = Math.min(box[2], B[2]),
        y1 = Math.min(box[3], B[3]);
      if (x0 <= x1 && y0 <= y1) cover(x0, y0, x1, y1, i);
    };
    const open = () => {
      box[0] = box[1] = 1e9;
      box[2] = box[3] = -1e9;
    };
    if (eye != cam) cover(0, 0, X, Y, -1); // here the walls need the longer way of the shader
    for (const V of views) {
      if (V.path.length) cover(...V.box, -1);
      for (const p of bits) {
        open();
        span(V, p[0], p[1], p[2], 0.28);
        inView(V, -1);
      }
    }
    for (let i = 0; i < n; i++) {
      const o = 4 * WIDE * i,
        r = TH[o + 3];
      for (const V of views) {
        open();
        span(V, TH[o], TH[o + 1], TH[o + 2], r);
        if (TH[o + 7] > 0.5) span(V, TH[o + 4], TH[o + 5], TH[o + 6], r);
        inView(V, i);
      }
    }
    for (const B of rest) {
      const d = Math.min(ny - 1, Math.floor(B[3] / CELL));
      for (let y = Math.max(0, Math.floor(B[1] / CELL)); y <= d; y++)
        for (let x = Math.max(0, Math.floor(B[0] / CELL)); x <= Math.min(nx - 1, Math.floor(B[2] / CELL)); x++)
          count[y * nx + x] = -1;
    }
    let m = 0,
      w = all,
      s = 0;
    for (let q = 0; q < all; q++) {
      const k = count[q],
        o = 4 * (k ? m++ : --w),
        l = k > 1 ? k - 1 : 0;
      CELLS[o] = q % nx;
      CELLS[o + 1] = (q / nx) | 0;
      CELLS[o + 2] = s;
      CELLS[o + 3] = k < 0 || s + l > ITEMS.length ? -1 : l;
      if (CELLS[o + 3] > 0) {
        stamp[q] = s;
        s += l;
      } else stamp[q] = -1;
    }
    for (let e = 0; e < np; e += 2) if (stamp[pairs[e]] >= 0) ITEMS[stamp[pairs[e]]++] = pairs[e + 1];
    return [m, all - m, s];
  };
  const col3 = Q => [Q[0], Q[3], Q[6], Q[1], Q[4], Q[7], Q[2], Q[5], Q[8]],
    glow = [0, 0],
    INK = [
      [1, 0.36, 0.03],
      [0.06, 0.4, 1]
    ];
  // The direction of the light at the place x. Light also comes through the doors. Right at a door half of the directions lead
  // through it, so the light is the same on both sides, and a body going through is lit evenly.
  const SUN = unit([-0.22, -0.3, 0.93]);
  const lamp = (x, s) => {
    const w = W.mouths.map(g => {
      const p = rel(g, x),
        u = dot(p, p) - 1;
      return Math.atan2(1, Math.sqrt(Math.max(0, (u + Math.hypot(u, 2 * p[2])) / 2))) / Math.PI;
    });
    return [0, 1].reduce((v, k) => add(v, add(W.passDir(k ^ 1, s), s, -1), w[k] * (1 - 2 * w[k ^ 1])), s);
  };
  // The light from the directions s in the middle of the straight way from a to b, seen from a. `lamp` needs room coordinates.
  const lit = (a, b, ...s) => {
    const m = sc(add(a, b), 0.5),
      w = doorsOn(a, m);
    w.push(...W.out(W.along(w, m)));
    const x = W.along(w, m);
    return s.map(s => passAll(back(w), lamp(x, s)));
  };
  // Bodies for the shader, sorted into groups of eight neighbours. A body near a door is given several times: at its own
  // place, and where it is seen through each door. The shader finds out which of them is there, for every point.
  const bodies = () => {
    const L = [],
      S = view.marked || (() => false);
    const solid = (a, r, b, rod, c, mark) => {
      const all = [[a, b, ...lit(a, b, SUN, [0, 0, 1])]];
      // the copies through each door, and the copies of these through the next one
      const copies = ([x, y, s, u], from, deep) => {
        for (let k = 0; k < 2; k++) {
          if (k == from || !touches(k, x, y, r)) continue;
          const q = [W.pass(k, x), W.pass(k, y), W.passDir(k, s), W.passDir(k, u)];
          all.push(q);
          if (deep) copies(q, k ^ 1, 0);
        }
      };
      copies(all[0], -1, 1);
      for (const [x, y, s, u] of all)
        if (L.length < MAXT)
          L.push([...x, r, ...y, rod, ...a, all.length > 1 ? 1 : 0, ...c, mark ? 2 : 1, 0, 0, 0, 0, ...s, 0, ...u, 0]);
    };
    // Things given in room coordinates. A wire can begin in an opening, so we start a little further on, clearly on its side.
    const fixed = (a, r, b, ...o) => {
      a = add(a, add(b, a, -1), 0.001);
      const w = W.into(a);
      solid(W.along(w, a), r, W.along(w, b), ...o);
    };
    for (const b of W.balls) if (!b.foot) solid(b.x, b.r * b.size, b.x, 0, HUE[b.hue], S(b));
    for (const l of W.links)
      if (l.show) solid(l.a.x, l.r * Math.min(l.a.size, l.b.size), W.seen(l.w, l.b.x), 1, HUE[l.hue], S(l.a));
    for (const B of W.bars) fixed(B.a, B.r, B.b, B.column ? 2 : 1, B.colour || HUE[B.hue]);
    for (const H of W.wheels) {
      const m = S(H);
      fixed(add(H.c, H.u, -0.12), 0.09, add(H.c, H.u, 0.12), 1, HUE[1], m);
      W.paddles(H).forEach((e, i) => fixed(add(H.c, sc(e, 0.1)), H.r, add(H.c, sc(e, H.R)), 1, HUE[i ? 1 : 2], m));
    }
    // the arm of a swinging mouth
    for (const G of W.mouths) {
      const L = W.PATHS[G.motion.prog]?.arm;
      if (!L) continue;
      const x = add(G.T.c, [0, 0, -L]),
        u = add(x, G.c, -1);
      fixed(add(x, [0, 0.14, 0]), 0.09, add(x, [0, -0.14, 0]), 1, HUE[1]);
      fixed(x, 0.045, add(G.c, u, 1 / no(u)), 1, HUE[1]);
    }
    for (const E of W.emitters) if (E.nozzle) fixed(E.at, 0.12, add(E.at, E.dir, 0.16), 1, [0.35, 0.4, 0.42], S(E));
    // order along a space-filling curve
    const code = b => {
      let c = 0;
      const q = [0, 1, 2].map(d => Math.max(0, Math.min(31, Math.floor((b[d] + 5) * 3.2))));
      for (let i = 4; i >= 0; i--) for (let d = 0; d < 3; d++) c = c * 2 + ((q[d] >> i) & 1);
      return c;
    };
    if (L.length > 8) {
      for (const b of L) b.push(code(b));
      L.sort((a, b) => a[4 * WIDE] - b[4 * WIDE]);
    }
    let ng = 0;
    const heads = [];
    L.forEach((b, i) => {
      TH.set(b.slice(0, 4 * WIDE), 4 * WIDE * i);
    });
    for (let i = 0; i < L.length; i += 8, ng++) {
      const G = L.slice(i, i + 8),
        lo = [9e9, 9e9, 9e9],
        hi = [-9e9, -9e9, -9e9];
      for (const b of G)
        for (let d = 0; d < 3; d++) {
          lo[d] = Math.min(lo[d], b[d], b[4 + d]);
          hi[d] = Math.max(hi[d], b[d], b[4 + d]);
        }
      const c = sc(add(lo, hi), 0.5),
        r = Math.max(...G.map(b => b[3] + Math.max(no(add(b.slice(0, 3), c, -1)), no(add(b.slice(4, 7), c, -1)))));
      heads.push([...c, r + 1e-3]);
    }
    heads.forEach((h, i) => TH.set(h, 4 * WIDE * i + 16));
    return [L.length, ng];
  };
  const slide = dt => {
    for (const [a, b] of [
      ['r', 'right'],
      ['b', 'bottom'],
      ['u', 'up'],
      ['s', 'side']
    ])
      inset[a] += (inset[b] - inset[a]) * (Math.abs(inset[b] - inset[a]) < 0.5 ? 1 : 1 - Math.exp(-dt * 12));
  };
  view.render = dt => {
    slide(dt);
    if (view.plane) return view.flat();
    const [w, h] = size(),
      dp = Math.min(3, (devicePixelRatio || 1) * view.scale),
      X = Math.max(2, Math.round(w * dp)),
      Y = Math.max(2, Math.round(h * dp));
    if (cv.width != X || cv.height != Y) {
      cv.width = X;
      cv.height = Y;
      fbo && canvases(X, Y);
    }
    if (!fbo) canvases(X, Y);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    setEye();
    const g = W.mouths,
      [mx, my] = middle(),
      mid = [(mx / w) * X, (1 - my / h) * Y];
    const common = q => {
      gl.useProgram(q.p);
      gl.uniform2f(q.u('res'), X, Y);
      gl.uniform2f(q.u('mid'), ...mid);
      gl.uniform1f(q.u('foc'), foc(X, Y));
      gl.uniform3fv(q.u('camP'), eye.at);
      gl.uniformMatrix3fv(q.u('camM'), false, [...eye.R, ...eye.U, ...eye.f]);
      gl.uniform3fv(
        q.u('mouth'),
        g.flatMap(G => G.c)
      );
      gl.uniformMatrix3fv(
        q.u('Q'),
        false,
        g.flatMap(G => col3(G.Q))
      );
      gl.uniform2f(q.u('bend'), Math.sin(W.cut), Math.cos(W.cut));
      gl.uniform2f(q.u('rest'), Math.sin(W.fieldCut), Math.cos(W.fieldCut));
    };
    const [views, rest] = images(X, Y, mid),
      [n, ng] = (divide(), bodies()),
      [some, bare, items] = sort(X, Y, mid, views, rest, n);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, list);
    if (items)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, Math.ceil(items / 1024), gl.RED_INTEGER, gl.UNSIGNED_SHORT, ITEMS);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, Math.max(1, n), gl.RGBA, gl.FLOAT, TH);
    const scene = q => {
      common(q);
      gl.uniform3fv(q.u('room'), W.ROOM);
      gl.uniform1i(q.u('things'), 0);
      gl.uniform1i(q.u('nb'), n);
      gl.uniform1i(q.u('ng'), ng);
      gl.uniform1i(q.u('list'), 2);
      gl.uniform1i(q.u('dark'), 3);
      gl.uniform1i(q.u('deep'), q == plain ? 1 : view.deep);
    };
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(shades);
    gl.bindFramebuffer(gl.FRAMEBUFFER, darkFbo);
    gl.viewport(0, 0, DARK, DARK);
    scene(dusk);
    gl.uniform2f(dusk.u('res'), DARK, DARK);
    gl.clearBufferfv(gl.COLOR, 0, [1, 1, 1, 1]);
    const much = shadows(n);
    gl.bindBuffer(gl.ARRAY_BUFFER, shadeBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, SHADE, 0, 8 * much);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MIN);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, much);
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, dark);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, X, Y);
    gl.bindVertexArray(cells);
    gl.bindBuffer(gl.ARRAY_BUFFER, cellBuf);
    gl.bufferData(gl.ARRAY_BUFFER, CELLS, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 2; k++) glow[k] += ((view.lit?.(k) ?? 0) - glow[k]) * (1 - Math.exp(-dt * 18));
    for (const [q, from, much] of [
      [full, 0, some],
      [plain, some, bare]
    ]) {
      if (!much) continue;
      scene(q);
      gl.uniform4fv(
        q.u('ink'),
        INK.flatMap((c, k) => [...c, glow[k]])
      );
      gl.vertexAttribIPointer(0, 4, gl.INT, 16, 16 * from);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, much);
    }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, pic);
    gl.useProgram(post.p);
    gl.uniform1i(post.u('pic'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, ends);
    nl = 0;
    const px = foc(X, Y) / 660 / view.lens;
    arrows(dt, px);
    trails();
    gl.enable(gl.BLEND);
    common(line);
    gl.uniform1i(line.u('things'), 0);
    gl.uniform1i(line.u('ends'), 1);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, DATA, 0, 16 * nl);
    gl.enable(gl.SCISSOR_TEST);
    if (nl)
      for (const { path, box, turn, shift } of views) {
        gl.uniformMatrix3fv(line.u('turn'), false, turn);
        gl.uniform3fv(line.u('shift'), shift);
        gl.uniform1i(line.u('legs'), path.length);
        gl.uniform1iv(line.u('path'), [...path, ...Array(16 - path.length).fill(-1)]);
        gl.scissor(box[0], box[1], box[2] - box[0], box[3] - box[1]);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nl);
      }
    gl.disable(gl.SCISSOR_TEST);
  };
  // Finds what lies under the finger. The line of sight continues through the doors. Returns
  //   what  'ball', 'ring', 'wheel', 'jet', 'door' (the opening of a ring) or 'wall'
  //   x     the point along the straight line, w the doors crossed on the way, y the real point
  // The search runs in room coordinates, in which the camera is given. For a ball, w and y lead on to the coordinates of the
  // ball.
  view.pick = (X, Y, slack = 12, skip) => {
    const g = W.mouths,
      k0 = foc(...size()),
      [o0, d0] = view.ray(X, Y),
      w = [],
      places = new Map(),
      place = b => {
        if (!places.has(b)) places.set(b, W.along(W.out(b.x), b.x));
        return places.get(b);
      };
    let o = o0,
      d = d0,
      run = 0,
      door = null;
    const at = (t, hit) => {
      const e = hit.b ? back(W.out(hit.b.x)) : [];
      return {
        ...hit,
        t: run + t,
        x: add(o0, d0, run + t),
        w: tidy([...w, ...e]),
        y: W.along(e, add(o, d, t)),
        dir: passAll(e, d)
      };
    };
    for (let leg = 0; leg < 5; leg++) {
      let t = 60,
        via = -1;
      for (const k of [0, 1]) {
        const s = 60 * pierce(k, o, add(o, d, 60), W.fieldCut);
        if (s > 1e-4 && s < t) {
          t = s;
          via = k;
        }
      }
      let best = null,
        m = 1e9;
      // `D` is the distance on the screen in pixels from the edge of the object
      const offer = (s, D, lim, hit) => {
        if (s <= 0.05 || s > t + 0.4 || D > lim) return;
        const score = Math.max(0, D) + (D > 0 ? 6 : 0) + s * 0.01;
        if (score < m) {
          m = score;
          best = at(s, hit);
        }
      };
      const near = (c, r, lim, hit) => {
        const v = add(c, o, -1),
          s = dot(v, d);
        offer(s, ((no(add(v, d, -s)) - r) * k0) / (run + s), lim, hit);
      };
      const seg = (a, b, r, lim, hit) => {
        // closest point of the segment to the line of sight
        const e = add(b, a, -1),
          q = add(a, o, -1),
          A = dot(e, e),
          B = dot(e, d),
          N = A - B * B,
          u = N > 1e-9 ? Math.max(0, Math.min(1, (B * dot(q, d) - dot(q, e)) / N)) : 0.5;
        near(add(a, e, u), r, lim, hit);
      };
      const lim = leg ? slack * 0.6 : slack,
        hole = via < 0 ? null : rel(g[via], add(o, d, t));
      for (const b of W.balls) if (!b.gone && !b.foot && b !== cam.ride && b !== skip) near(place(b), b.r, lim, { what: 'ball', b });
      for (const l of W.links)
        if (l.show && !l.a.gone && l.a !== skip && !tidy([...back(W.out(l.a.x)), ...l.w, ...W.out(l.b.x)]).length)
          seg(place(l.a), place(l.b), l.r, lim * 0.7, { what: 'ball', b: l.a });
      // the space inside a frame counts too, after everything solid
      const seen = new Set();
      for (const b of W.balls) {
        if (!b.part || b.soft || b.gone || seen.has(b.part) || b.part === skip?.part) continue;
        seen.add(b.part);
        const L = W.body(b),
          c = W.centre(b),
          r = 0.7 * Math.max(...L.map(q => no(add(place(q), c, -1)))),
          u = add(c, o, -1),
          s = dot(u, d);
        if (no(add(u, d, -s)) < r && s > 0.05 && s < t && 5 + s * 0.01 < m) {
          m = 5 + s * 0.01;
          best = at(s, { what: 'ball', b });
        }
      }
      for (const H of W.wheels)
        for (const e of W.paddles(H)) seg(H.c, add(H.c, e, H.R), H.r, lim * 0.7, { what: 'wheel', H });
      for (const E of W.emitters) if (E.nozzle) near(E.at, 0.16, lim, { what: 'jet', E });
      g.forEach((G, k) => {
        if (skip === k) return;
        for (let i = 0; i < 48; i++) {
          const f = j => lab(G, [Math.cos((j * Math.PI) / 24), Math.sin((j * Math.PI) / 24), 0]);
          seg(f(i), f(i + 1), W.RIM, k == via && Math.hypot(hole[0], hole[1]) < 0.86 ? 7 : lim * 1.3, {
            what: 'ring',
            k
          });
        }
      });
      if (best) return { ...best, door };
      if (via < 0) break;
      const p = rel(g[via], add(o, d, t));
      if (!door) door = at(t, { what: 'door', k: via, p: [p[0], p[1], 0] });
      run += t;
      w.push(via);
      o = lab(g[via ^ 1], p);
      d = W.passDir(via, d);
      o = add(o, d, 1e-4);
    }
    // the wall behind everything
    let t = 1e9,
      n = null;
    for (let i = 0; i < 3; i++) {
      const s = (Math.sign(d[i]) * W.ROOM[i] - o[i]) / d[i];
      if (s > 0 && s < t) {
        t = s;
        n = [0, 1, 2].map(j => (j == i ? -Math.sign(d[i]) : 0));
      }
    }
    const wall = t < 60 && at(t, { what: 'wall', n });
    if (door && !w.length) return door;
    return door ? { ...door, wall } : wall || at(5, { what: 'none' });
  };
  return view;
};
if (typeof module != 'undefined') module.exports = View;
