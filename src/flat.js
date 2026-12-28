// The flat view: the room seen straight from the front, with a flat slice through its middle (y = 0) that shows how strongly and
// which way a ball at rest is pulled at every place. The simulation is the same as in the 3D view.
//
// Bodies, arrows and colours are given in the coordinates of the present doors. So a thing is cut where it crosses a door, and the
// pull jumps there, also at a bulging door.
const Flat = (cv, W, view) => {
  const { add, sc, dot, rel, lab } = Field,
    no = v => Math.hypot(...v),
    pen = cv.getContext('2d'),
    STEP = 0.34, // distance between the arrows
    FINE = 3, // pieces of colour between two arrows
    CORE = 0.17, // closer to a rim the colour stays the same, as the pull grows without limit there
    CLOSE = 0.62, // up to this distance from a rim the pull is computed for every piece of colour
    FAR = 0.85, // and from here on it is taken from the arrows around
    heat = document.createElement('canvas'),
    glow = heat.getContext('2d');
  let P = [], // the places of the arrows, with the present pull g
    key = '',
    turn = 0,
    nx = 0,
    nz = 0;
  // Colour for a pull of the size m: dark where it is as in a room without portals, orange where it is stronger, blue where weaker.
  // Every doubling is one more step.
  const DARK = [13, 20, 25],
    MORE = [DARK, [62, 40, 30], [118, 62, 30], [176, 92, 36], [226, 138, 62]],
    LESS = [DARK, [16, 44, 62], [22, 72, 100], [34, 104, 138]],
    ramp = (L, q) => {
      const i = Math.min(L.length - 2, Math.floor(q)),
        f = Math.min(1, q - i);
      return L[i].map((v, k) => v + (L[i + 1][k] - v) * f);
    },
    // steps above or below the pull in a room without portals. Without gravity a pull of 1 is the first step.
    steps = m => (no(W.G) ? Math.log2(Math.max(0.05, m) / no(W.G)) : Math.log2(1 + m)),
    colour = m => {
      const q = steps(m);
      return ramp(q < 0 ? LESS : MORE, Math.abs(q)).map(Math.round);
    },
    tint = m => {
      const q = Math.max(-1, Math.min(1, steps(m) / 1.5)),
        c = q < 0 ? [0.5, 0.82, 1] : [1, 0.7, 0.4];
      return [0.96, 0.93, 0.87].map((v, k) => v + (c[k] - v) * Math.abs(q));
    };
  const field = () => {
    const [X, , Z] = W.ROOM,
      k = [X, Z].join();
    if (k != key) {
      key = k;
      nx = Math.floor((2 * X) / STEP);
      nz = Math.floor((2 * Z) / STEP);
      P = [];
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) P.push({ x: [((i + 0.5) / nx) * 2 * X - X, 0.001, Z - ((j + 0.5) / nz) * 2 * Z] });
      heat.width = nx * FINE;
      heat.height = nz * FINE;
    }
    // All places are brought up to date at the same time. A slow device does it only for every second or third picture.
    if (--turn > 0 && P[0].g) return;
    const t0 = performance.now();
    P.forEach(p => ([p.d, p.y] = rim(p.x)));
    W.fieldsAt(P.map(p => p.y)).forEach((q, i) => {
      if (q.g.every(Number.isFinite)) P[i].g = q.g;
      else P[i].g ||= W.G;
    });
    // The colour between the places is a mean of those around it, without the ones behind a door.
    const w = nx * FINE,
      h = nz * FINE,
      I = glow.createImageData(w, h),
      sn = Math.sin(W.cut),
      co = Math.cos(W.cut),
      M = W.mouths,
      m = P.map(p => Math.min(60, no(p.g))),
      own = M.map(G => P.map(p => rel(G, p.x))),
      side = q => sn * (dot(q, q) - 1) - 2 * co * q[2],
      cut = (a, b) => {
        const s = side(a),
          t = side(b);
        if (s < 0 == t < 0) return false;
        const f = s / (s - t),
          q = add(a, add(b, a, -1), f),
          u = dot(q, q) - 1;
        return u < 0.02 && 2 * sn * q[2] + co * u < 0;
      };
    const late = []; // the pieces close to a rim: number, place, colour from the arrows and its share
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = [((i + 0.5) / w) * 2 * X - X, 0.001, Z - ((j + 0.5) / h) * 2 * Z],
          u = Math.max(0, Math.min(nx - 1.001, (i + 0.5) / FINE - 0.5)),
          v = Math.max(0, Math.min(nz - 1.001, (j + 0.5) / FINE - 0.5)),
          a = Math.floor(u),
          b = Math.floor(v),
          near = M.map((G, k) => k).filter(k => no(add(x, M[k].c, -1)) < 1.6),
          here = near.map(k => rel(M[k], x));
        let sum = 0,
          all = 0;
        for (let e = 0; e < 4; e++) {
          const n = (b + (e >> 1)) * nx + a + (e & 1),
            f = Math.abs(1 - (e & 1) - (u - a)) * Math.abs(1 - (e >> 1) - (v - b)) + 1e-4;
          if (near.some((k, l) => cut(here[l], own[k][n]))) continue;
          sum += f * m[n];
          all += f;
        }
        const n = j * w + i,
          [d, y] = near.length ? rim(x) : [9],
          mean = all ? sum / all : 0,
          share = all ? Math.max(0, Math.min(1, (d - CLOSE) / (FAR - CLOSE))) : 0;
        if (share < 1) late.push([n, y, mean, share]);
        else I.data.set([...colour(mean), 255], 4 * n);
      }
    for (let i = 0; i < late.length; i += 4096)
      W.fieldsAt(late.slice(i, i + 4096).map(p => p[1])).forEach((q, e) => {
        const [n, , mean, share] = late[i + e],
          g = Math.min(60, no(q.g)) || 0;
        I.data.set([...colour(g + (mean - g) * share * share * (3 - 2 * share)), 255], 4 * n);
      });
    glow.putImageData(I, 0, 0);
    turn = view.exact ? 1 : Math.min(3, Math.ceil((performance.now() - t0) / 13));
  };
  // The distance of the point x from the nearest rim, and x moved away from this rim to the distance CORE if it is closer
  const rim = x => {
    let d = 9,
      y = x;
    for (const G of W.mouths) {
      const q = rel(G, x),
        h = Math.hypot(q[0], q[1]) || 1e-9,
        o = [q[0] / h, q[1] / h, 0],
        u = add(q, o, -1),
        l = no(u) || 1e-9;
      if (l >= d) continue;
      d = l;
      y = l < CORE ? lab(G, add(o, u, CORE / l)) : x;
    }
    return [d, y];
  };
  const css = (c, a = 1) => `rgba(${c.map(v => Math.round(255 * Math.min(1, v))).join()},${a})`,
    INK = ['#ff8a1f', '#4b9dff'];
  // A way from x to y in pieces that end at the doors
  const pieces = (x, y, first) => {
    if (first) {
      // the way starts at `first`, and only the part from x to y is wanted
      let d = add(y, x, -1),
        a = first,
        e = sc(add(x, first, -1), 1 / 12);
      for (let i = 0; i < 12; i++) {
        const c = add(a, e),
          w = W.crossed(a, c);
        a = W.along(w, c);
        for (const k of w) [d, e] = [W.passDir(k, d), W.passDir(k, e)];
      }
      return pieces(a, add(a, d));
    }
    const L = [],
      n = Math.max(2, Math.ceil(no(add(y, x, -1)) / 0.02));
    let d = sc(add(y, x, -1), 1 / n),
      a = x,
      b = x;
    for (let i = 0; i < n; i++) {
      const c = add(b, d),
        w = W.crossed(b, c);
      if (w.length) {
        L.push([a, b]);
        a = W.along(w, c);
        for (const k of w) d = W.passDir(k, d);
        b = a;
      } else b = c;
    }
    L.push([a, b]);
    return L;
  };
  const draw = pointer => {
    const [w, h] = view.size(),
      r = Math.min(2, devicePixelRatio || 1);
    if (cv.width != Math.round(w * r) || cv.height != Math.round(h * r)) {
      cv.width = Math.round(w * r);
      cv.height = Math.round(h * r);
    }
    pen.setTransform(r, 0, 0, r, 0, 0);
    pen.fillStyle = '#0b1113';
    pen.fillRect(0, 0, w, h);
    const at = x => view.toScreen([x[0], 0, x[2]]),
      [X, , Z] = W.ROOM,
      [x0, y0] = at([-X, 0, Z]),
      [x1, y1] = at([X, 0, -Z]),
      s = (x1 - x0) / 2 / X;
    if (view.arrows) {
      field();
      pen.imageSmoothingEnabled = true;
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(heat, x0, y0, x1 - x0, y1 - y0);
      pen.lineCap = 'round';
      for (const p of P) {
        const m = no(p.g),
          [a, b] = at(p.x),
          clear = Math.max(0, Math.min(1, (p.d - CORE) / 0.4));
        if (!clear) continue;
        pen.globalAlpha = clear;
        // A dart, sharp at the end that it points to. It is longer where the pull is stronger, and faint where the pull is as in a room without portals.
        const G = no(W.G),
          odd = Math.min(1, no(add(p.g, W.G, -1)) / (G ? 0.5 * G : 1.5)),
          l = STEP * s * Math.min(1.25, 0.3 + 0.5 * Math.log2(1 + m / (G || 3))),
          u = p.g[0] / (m || 1),
          v = -p.g[2] / (m || 1),
          r = 0.035 * s * (0.75 + 0.5 * odd);
        if (m < 0.05) {
          pen.fillStyle = '#f4eedd40';
          pen.fillRect(a - 1, b - 1, 2, 2);
          continue;
        }
        const ex = a - (u * l) / 2, // the blunt end
          ey = b - (v * l) / 2;
        pen.fillStyle = css(tint(m), 0.22 + 0.7 * odd);
        pen.beginPath();
        pen.moveTo(a + (u * l) / 2, b + (v * l) / 2);
        pen.lineTo(ex - v * r, ey + u * r);
        pen.arc(ex, ey, r, Math.atan2(u, -v), Math.atan2(-u, v));
        pen.closePath();
        pen.fill();
      }
      pen.globalAlpha = 1;
    } else {
      pen.fillStyle = '#17333a';
      pen.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    pen.strokeStyle = '#a9b0ac';
    pen.lineWidth = 2;
    pen.strokeRect(x0, y0, x1 - x0, y1 - y0);
    // trails
    for (const b of W.balls) {
      if ((b.part && !b.lead) || !view.trail) continue;
      const L = [...b.trail, { x: b.x, w: b.pend, t: W.t }];
      for (let i = 1; i < L.length; i++) {
        const f = 1 - (W.t - L[i].t) / b.tail;
        if (L[i].w.length || f <= 0) continue;
        pen.strokeStyle = css(view.HUE[b.hue], 0.5 * f);
        pen.lineWidth = Math.max(1, b.r * s);
        pen.beginPath();
        pen.moveTo(...at(L[i - 1].x));
        pen.lineTo(...at(L[i].x));
        pen.stroke();
      }
    }
    // things in front of or behind the slice are fainter
    const show = y => 1 - 0.65 * Math.min(1, Math.abs(y) / 2.5),
      rod = (x, y, r, c) => {
        for (const [a, b] of pieces(x, y)) {
          pen.strokeStyle = css(c, show((a[1] + b[1]) / 2));
          pen.lineWidth = Math.max(1.5, 2 * r * s);
          pen.beginPath();
          pen.moveTo(...at(a));
          pen.lineTo(...at(b));
          pen.stroke();
        }
      },
      ball = (x, r, c) => {
        pen.fillStyle = css(c, show(x[1]));
        pen.beginPath();
        pen.arc(...at(x).slice(0, 2), Math.max(1, r * s), 0, 7);
        pen.fill();
      };
    pen.lineCap = 'round';
    for (const B of W.bars) {
      if (!B.column) {
        rod(B.a, B.b, B.r, view.HUE[B.hue]);
        continue;
      }
      // a column is filled with lines along it, each cut at the doors
      const n = Math.ceil(B.r * s);
      pen.lineCap = 'butt';
      for (let i = -n; i <= n; i++) {
        const d = [(B.r * i) / n, 0, 0],
          edge = Math.abs(i) >= n - 1;
        pen.strokeStyle = edge ? '#93a3a8' : '#3c4a50';
        pen.lineWidth = edge ? 1.5 : 2;
        for (const [a, b] of pieces(add(B.a, d), add(B.b, d))) {
          pen.beginPath();
          pen.moveTo(...at(a));
          pen.lineTo(...at(b));
          pen.stroke();
        }
      }
      pen.strokeStyle = '#93a3a8';
      pen.lineWidth = 2;
      const tops = [-1, 1].map(e => pieces(add(B.a, [e * B.r, 0, 0]), add(B.b, [e * B.r, 0, 0])).pop()[1]);
      pen.beginPath();
      pen.moveTo(...at(tops[0]));
      pen.lineTo(...at(tops[1]));
      pen.stroke();
      pen.lineCap = 'round';
    }
    for (const H of W.wheels) for (const e of W.paddles(H)) rod(H.c, add(H.c, e, H.R), H.r, view.HUE[1]);
    for (const E of W.emitters) if (E.nozzle) rod(E.at, add(E.at, E.dir, 0.16), 0.12, [0.5, 0.55, 0.57]);
    for (const l of W.links) if (l.show) rod(l.a.x, W.seen(l.w, l.b.x), l.r * l.a.size, view.HUE[l.hue]);
    // cubes are solid: lines from side to side, each cut at the doors
    for (const b of W.balls) {
      if (b.kind != 'cube' || !b.lead) continue;
      const B = W.body(b),
        at0 = q => {
          if (q === b) return b.x;
          const l = W.links.find(l => l.a === b && l.b === q);
          return l && W.seen(l.w, q.x);
        },
        C = B.map(at0);
      if (B[0] !== b || C.length != 8 || C.some(q => !q)) continue;
      const mid = (i, j) => sc(add(C[i], C[j]), 0.5),
        [o, u, v] = [mid(0, 2), mid(1, 3), mid(4, 6)],
        n = Math.ceil((no(add(v, o, -1)) * s) / 2);
      pen.globalAlpha = b.size;
      pen.lineCap = 'butt';
      for (let i = 0; i <= n; i++) {
        const d = sc(add(v, o, -1), i / n);
        pen.strokeStyle = css(sc(view.HUE[b.hue], 0.72));
        pen.lineWidth = 3;
        for (const [p, q] of pieces(add(o, d), add(u, d), b.x)) {
          pen.beginPath();
          pen.moveTo(...at(p));
          pen.lineTo(...at(q));
          pen.stroke();
        }
      }
      pen.globalAlpha = 1;
      pen.lineCap = 'round';
    }
    for (const l of W.links) if (l.show && l.a.kind == 'cube') rod(l.a.x, W.seen(l.w, l.b.x), l.r * l.a.size, view.HUE[l.hue]);
    for (const b of W.balls) if (!b.foot) ball(b.x, b.r * b.size, view.HUE[b.hue]);
    // the arm of a swinging portal
    for (const G of W.mouths) {
      const L = W.PATHS[G.motion.prog]?.arm;
      if (L) rod(add(G.T.c, [0, 0, -L]), G.c, 0.045, view.HUE[1]);
    }
    // the portals: the ring as seen from the front, and the cut of the slice through the opening
    W.mouths.forEach((G, k) => {
      const ring = Array.from({ length: 49 }, (_, i) => at(lab(G, [Math.cos((i * Math.PI) / 24), Math.sin((i * Math.PI) / 24), 0])));
      pen.strokeStyle = INK[k];
      pen.lineWidth = 2;
      pen.globalAlpha = 0.55;
      pen.beginPath();
      ring.forEach((p, i) => (i ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1])));
      pen.stroke();
      pen.globalAlpha = 1;
      // the two places where the slice meets the ring
      const u = [G.Q[3], G.Q[4], G.Q[5]], // the part of each axis of the portal across the slice
        A = Math.hypot(u[0], u[1]),
        c = -G.c[1] / (A || 1);
      if (A < 0.2 || Math.abs(c) >= 1) return;
      const f = Math.atan2(u[1], u[0]),
        e = Math.acos(c),
        ends = [f - e, f + e].map(t => [Math.cos(t), Math.sin(t)]),
        L = [];
      // the opening is a cap over the disc: its height at the distance r from the middle
      for (let i = 0; i <= 40; i++) {
        const q = i / 40;
        let y = [ends[0][0] + (ends[1][0] - ends[0][0]) * q, ends[0][1] + (ends[1][1] - ends[0][1]) * q],
          z = 0;
        const t = Math.sin(W.cut),
          o = Math.cos(W.cut),
          rr = y[0] ** 2 + y[1] ** 2;
        // t (rr + z^2 - 1) = 2 o z on the side away from the angle
        if (Math.abs(t) > 1e-6) z = (o - Math.sqrt(Math.max(0, o * o + t * t * (1 - rr)))) / t;
        L.push(at(lab(G, [...y, z])));
      }
      pen.lineWidth = 14;
      pen.globalAlpha = 0.22;
      pen.beginPath();
      L.forEach((p, i) => (i ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1])));
      pen.stroke();
      pen.globalAlpha = 1;
      pen.lineWidth = 4;
      pen.beginPath();
      L.forEach((p, i) => (i ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1])));
      pen.stroke();
      pen.fillStyle = INK[k];
      for (const p of [L[0], L.at(-1)]) {
        pen.beginPath();
        pen.arc(p[0], p[1], Math.max(4, 0.065 * s), 0, 7);
        pen.fill();
      }
    });
    // the pull under the pointer
    if (view.arrows && pointer) {
      const x = [((pointer[0] - x0) / (x1 - x0)) * 2 * X - X, 0.001, Z - ((pointer[1] - y0) / (y1 - y0)) * 2 * Z];
      if (Math.abs(x[0]) < X && Math.abs(x[2]) < Z) {
        const g = no(W.fieldsAt([x])[0].g);
        if (Number.isFinite(g)) {
          pen.font = '600 13px Inter, system-ui, sans-serif';
          pen.textAlign = 'left';
          pen.lineWidth = 4;
          pen.strokeStyle = '#0d1315d0';
          const t = 'acceleration ' + (g > 99 ? '> 99' : g.toFixed(1));
          pen.strokeText(t, pointer[0] + 14, pointer[1] - 10);
          pen.fillStyle = '#fff';
          pen.fillText(t, pointer[0] + 14, pointer[1] - 10);
        }
      }
    }
  };
  return draw;
};
