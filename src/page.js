// The page: input, panels, time, undo and saving. The room itself is in world.js, the picture in view.js.
(async () => {
  const $ = i => document.getElementById(i),
    cv = $('c'),
    bytes = () => Uint8Array.from(atob($('core').textContent.trim()), c => c.charCodeAt(0)),
    wasm = await (async () => WebAssembly.compile(bytes()))().catch(() => plainCore), // where WebAssembly is refused: the same program as JavaScript
    W = World([Field(4, 5, 10), Field(6, 7, 14)], Core(wasm)),
    { dot, cr, add, sc, mv, tv, mul, turn } = Field,
    no = v => Math.hypot(v[0], v[1], v[2]),
    unit = v => sc(v, 1 / (no(v) || 1)),
    I = [1, 0, 0, 0, 1, 0, 0, 0, 1],
    TAU = 2 * Math.PI;
  Object.assign(W.PATHS, PATHS);
  const text = i => $(i).textContent.trim(),
    view = View(
      cv,
      W,
      { scene: text('fs'), lineV: text('lv'), lineF: text('lf'), post: text('pf') },
      m => ($('msg').textContent = m)
    ),
    cam = view.cam,
    LIB = SCENES(),
    wide = matchMedia('(min-width:900px) and (min-height:500px)'),
    touchy = matchMedia('(pointer:coarse)').matches;
  const el = (tag, o = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(o)) k in e && k != 'list' ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.filter(k => k != null));
    return e;
  };
  // Icons.
  const SOURCE = 'https://github.com/CRG2K/moving-portals';
  const ICONS = {
    text: 'M5 5h14M5 10h14M5 15h14M5 20h8',
    unfold: 'M6 15l6-6 6 6',
    share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
    help: 'M9 9a3 3 0 1 1 4 2.800c-.700.300-1 .900-1 1.700M12 17h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20',
    menu: 'M4 6h16M4 12h16M4 18h16',
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    close: 'M6 6l12 12M18 6L6 18',
    add: 'M12 5v14M5 12h14',
    again: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5',
    play: 'M7 4l13 8-13 8z',
    pause: 'M8 5v14M16 5v14',
    tinker: 'M4 7h9M19 7h1M4 17h3M13 17h7M16 7m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M10 17m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    pin: 'M12 21v-7M7 14h10l-2-4V4H9v6z',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
    kick: 'M4 12h14M13 6l6 6-6 6',
    spin: 'M20 12a8 8 0 1 1-3-6.2M20 3v4h-4',
    sheet: 'M3 7c4-3 6 3 9 0s5-3 9 0v11c-4-3-6 3-9 0s-5-3-9 0zM12 7v11',
    flip: 'M3 12h18M8 8l4-4 4 4M8 16l4 4 4-4',
    arrows: 'M6 4v11M3 12l3 3 3-3M12 8v11M9 16l3 3 3-3M18 4v11M15 12l3 3 3-3',
    ring: 'M12 18c5 0 9-2.700 9-6s-4-6-9-6-9 2.700-9 6 4 6 9 6'
  };
  // The toys. A toy that stays where it is put has `place`.
  const THINGS = {
    ball: { name: 'Ball', icon: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16' },
    cube: { name: 'Cube', icon: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8' },
    domino: { name: 'Domino', icon: 'M8 3h8v18H8zM8 12h8' },
    person: {
      name: 'Doll',
      icon: 'M12 7a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M12 7v7M6 12l6-3 6 3M8 22l4-8 4 8'
    },
    rope: { name: 'Rope', icon: 'M5 3c0 6 7 4 7 9s7 3 7 9' },
    chain: {
      name: 'Pendulum',
      icon: 'M6 3h12M12 3l3 12M15.500 20a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5',
      place: true
    },
    wheel: {
      name: 'Wheel',
      icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9',
      place: true
    },
    jet: { name: 'Fountain', icon: 'M12 21v-8M6 21h12M8 10L5 6M12 9V3M16 10l3-4', place: true }
  };
  const icon = p => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = `<path d="${ICONS[p] || THINGS[p].icon}"/>`;
    return s;
  };
  // State of the page. `tune` is the toy in hand and how it is thrown.
  const TUNE = { speed: 8, size: 1, weight: 1, count: 1 },
    tune = { kind: 'ball', ...TUNE, pour: 'ball', tilt: false, sound: false },
    ROOM0 = W.ROOM.slice();
  const time = { rate: 1, paused: false, owed: 0, past: [], at: -1, next: 0 };
  let scene = LIB[0],
    sel = null,
    turning = false, // shows the rings for turning the selected thing
    exact = false, // shows the arrows and the numbers
    down = [0, 0, -1],
    now = 0,
    edited = false,
    lastEdit = 0,
    glide = null;
  // Message at the top, with an optional button.
  const toast = (m, ms = 2600, label, act) => {
    $('toast').replaceChildren(
      m,
      ...(label ? [el('button', { type: 'button', onclick: () => (toast(''), act()) }, label)] : [])
    );
    $('toast').classList.toggle('on', !!m);
    clearTimeout(toast.t);
    toast.t = setTimeout(() => $('toast').classList.remove('on'), ms);
  };
  const buzz = n => {
    try {
      navigator.vibrate?.(n);
    } catch {}
  };
  // Undo. Every entry is a complete copy of the room before a change.
  const undos = [],
    redos = [];
  const picture = () => ({ s: W.save(), scene, down: down.slice(), setup, tune: { ...tune } });
  const mark = (tag = '', what = '') => {
    const t = performance.now();
    if (tag && undos.length && undos.at(-1).tag == tag && t - lastEdit < 1500) {
      lastEdit = t;
      return;
    }
    lastEdit = t;
    undos.push({ ...picture(), tag, what });
    if (undos.length > 80) undos.shift();
    redos.length = 0;
    edited = dirty = true;
    dress();
  };
  // `setup` is the room at its start, together with all changes made by hand since. Restart goes back to it.
  let setup = null,
    dirty = false;
  const touch = b => W.body(b).forEach(q => (q.fresh = true));
  const adopt = erased => {
    dirty = false;
    const s = W.save(),
      { cut, phase, t, wires } = setup.world,
      new1 = new Set(s.balls.filter(b => b.fresh).map(b => b.id)),
      out = id => new1.has(id) || (erased && erased.has(id)),
      still = q => JSON.stringify([q.goal, q.motion]);
    for (const b of W.balls) b.fresh = false;
    setup = {
      ...setup,
      room: s.room,
      world: { ...s.world, cut, phase, t, wires: s.world.wires && wires },
      bars: s.bars.length ? setup.bars : [],
      wheels: s.wheels.map(H => ({ ...H, w: 0 })),
      emitters: s.emitters.map(E => ({ ...E, n: null, count: 0 })),
      mouths: s.mouths.map((g, k) =>
        still(g) == still(setup.mouths[k])
          ? setup.mouths[k]
          : {
              ...g,
              c: g.goal.c,
              Q: g.goal.Q,
              V: [0, 0, 0],
              O: [0, 0, 0],
              a: [0, 0, 0],
              dO: [0, 0, 0],
              T: { c: g.goal.c, Q: g.goal.Q, V: [0, 0, 0], O: [0, 0, 0] },
              at: { wheel: 0, tumble: 0, turn: 0, orbit: 0, slide: 0, amp: g.motion.amp, prog: 0 },
              on: true,
              dragged: false
            }
      ),
      balls: [
        ...setup.balls.filter(b => !out(b.id)),
        ...s.balls.filter(b => b.fresh).map(b => ({ ...b, v: [0, 0, 0], laps: 0, fresh: false }))
      ],
      links: [
        ...setup.links.filter(l => !out(l.a) && !out(l.b)),
        ...s.links.filter(l => new1.has(l.a) && new1.has(l.b))
      ]
    };
  };
  const same = s => {
    // finds the selected object again among the restored ones
    if (!sel) return;
    if (sel.b) sel.b = W.balls.find(b => b.id == sel.b.id);
    if (sel.H) sel.H = W.wheels.find(H => H.id == sel.H.id);
    if (sel.E) sel.E = W.emitters.find(E => E.id == sel.E.id);
    if (sel.what != 'portal' && !sel.b && !sel.H && !sel.E) select(null);
  };
  const restore = p => {
    const ride = cam.ride && cam.ride.id;
    W.load(p.s);
    p.s.room.forEach((v, i) => (W.ROOM[i] = v));
    down = p.down.slice();
    setup = p.setup;
    dirty = false;
    Object.assign(tune, p.tune);
    if (p.scene != scene) entitle(p.scene);
    if (ride) cam.ride = W.balls.find(b => b.id == ride) || null;
    if (ride && !cam.ride) land();
    same();
    view.newRoom();
    refresh();
  };
  const undo = (from, to) => {
    const p = from.pop();
    if (!p) return;
    to.push({ ...picture(), tag: p.tag, what: p.what });
    restore(p);
    time.past.length = 0;
    time.at = -1;
  };
  $('undo').onclick = () => undo(undos, redos);
  $('redo').onclick = () => undo(redos, undos);
  // Scenes.
  const entitle = s => {
    scene = s;
    $('scenes').lastChild.textContent = s.name;
    $('say').textContent = said(s);
  };
  const said = s => (s.say || '').replace('press and hold the floor', touchy ? 'press and hold the floor' : 'right-click the floor');
  const load = s => {
    pts.clear();
    W.speed = 1;
    W.bend = 0;
    Object.assign(tune, TUNE);
    time.rate = 1;
    ROOM0.forEach((v, i) => (W.ROOM[i] = v));
    W.clear();
    if (s.data) {
      if (s.data.emitters.some(E => E.kind && !THINGS[E.kind])) throw 0; // a toy unknown to this page
      s.data.room.forEach((v, i) => (W.ROOM[i] = v));
      W.load(s.data);
    } else {
      s.set(W);
      W.begin();
    }
    down = no(W.G) ? unit(W.G) : [0, 0, -1];
    leave();
    glide = null;
    select(null);
    select.t = 0;
    entitle(s);
    time.past.length = 0;
    time.at = -1;
    setup = W.save();
    view.lens = s.lens || 1;
    home(s);
    if (s.eye) Object.assign(cam, structuredClone(s.eye));
    view.settle();
    now = 0;
    view.wake();
    view.newRoom();
    edited = dirty = false;
    refresh();
  };
  const fade = f => {
    cv.style.opacity = 0;
    setTimeout(() => {
      f();
      cv.style.opacity = 1;
    }, 150);
  };
  const go = s => {
    mark('', 'leaving “' + scene.name + '”');
    fade(() => {
      try {
        load(s);
      } catch {
        load(LIB[0]);
        toast('This room cannot be opened.');
      }
      show(null);
      setPaused(false);
      edited = false;
    });
  };
  const again = () => {
    if (plane) return paper.again();
    if (dirty) adopt();
    mark('', 'the restart');
    fade(() => {
      const chosen = sel?.what == 'portal' && panel == 'object' && sel.k;
      leave();
      setup.room.forEach((v, i) => (W.ROOM[i] = v));
      W.load(setup);
      same();
      dirty = false;
      time.past.length = 0;
      time.at = -1;
      view.newRoom();
      if (time.paused) oneStep(); // the first things appear
      if (chosen === 0 || chosen === 1) select({ what: 'portal', k: chosen });
      refresh();
    });
  };
  // Selection.
  const NAME = ['orange portal', 'blue portal'],
    nameOf = s =>
      'the ' +
      (s.what == 'portal'
        ? NAME[s.k]
        : s.what == 'wheel'
          ? 'wheel'
          : s.what == 'jet'
            ? 'fountain'
            : (THINGS[s.b.kind] || THINGS.ball).name.toLowerCase());
  const select = s => {
    const was = sel;
    if (!s || !was || (s.b || s.H || s.E || s.k) !== (was.b || was.H || was.E || was.k)) {
      $('pbody').scrollTop = 0;
      fold = !wide.matches;
      turning = false;
    }
    sel = s;
    if (s) show('object');
    else if (panel == 'object') show(null);
    if (!was != !s) $('hint').classList.remove('on');
  };
  const keyOf = h =>
    !h
      ? null
      : h.what == 'ring'
        ? { what: 'portal', k: h.k }
        : h.what == 'ball'
          ? { what: 'body', b: h.b }
          : h.what == 'wheel'
            ? { what: 'wheel', H: h.H }
            : h.what == 'jet'
              ? { what: 'jet', E: h.E }
              : null;
  const centre = s =>
    s.what == 'portal' ? W.mouths[s.k].c : s.what == 'body' ? W.centre(s.b) : s.what == 'wheel' ? s.H.c : s.E.at;
  const reach = s =>
    s.what == 'portal'
      ? 1.07
      : s.what == 'wheel'
        ? s.H.R
        : s.what == 'jet'
          ? 0.2
          : Math.max(...W.body(s.b).map(q => no(add(W.room(q)[0], W.centre(s.b), -1)) + q.r));
  view.marked = b =>
    sel && ((sel.b && (b === sel.b || (b.part && b.part === sel.b.part))) || b === sel.H || b === sel.E);
  view.lit = k =>
    sel && sel.what == 'portal' && sel.k == k ? 0.55 : hover && hover.what == 'ring' && hover.k == k ? 0.35 : 0;
  // Portals.
  const flat = 0.07;
  const inRoom = c => c.map((v, i) => Math.max(-W.ROOM[i] + flat, Math.min(W.ROOM[i] - flat, v)));
  const shiftPortal = (k, c) => {
    W.mouths[k].goal.c = inRoom(c);
    if (W.wires) W.unstring();
  };
  const turnPortal = (k, R) => {
    const G = W.mouths[k].goal;
    G.Q = mul(R, G.Q);
    if (W.wires) W.unstring();
  };
  // Rotation putting the axis of a mouth along n. The top of the ring stays up where possible.
  const facing = n => {
    const x = unit(Math.abs(n[2]) > 0.9 ? cr([0, 1, 0], n) : cr([0, 0, 1], n)),
      y = cr(n, x);
    return [x[0], y[0], n[0], x[1], y[1], n[1], x[2], y[2], n[2]];
  };
  // Puts a portal flat on a wall. The orange one opens towards the room with its front, the blue one with its back, so
  // that whatever enters one comes out into the room.
  const onWall = (k, x, n) => {
    const G = W.mouths[k].goal,
      d = n.findIndex(v => v);
    G.c = x.map((v, i) =>
      i == d ? -n[i] * (W.ROOM[i] - flat) : Math.max(-W.ROOM[i] + 1.1, Math.min(W.ROOM[i] - 1.1, v))
    );
    G.Q = facing(sc(n, k ? -1 : 1));
    if (W.wires) W.unstring();
  };
  const halt = k => {
    const g = W.mouths[k];
    // the portal stays where it is now
    g.goal = { c: g.c.slice(), Q: g.Q.slice() };
    g.T = { c: g.c.slice(), Q: g.Q.slice(), V: [0, 0, 0], O: [0, 0, 0] };
    g.motion = { ...W.STILL };
    for (const n in g.at) g.at[n] = 0;
    for (const n in g.rate) g.rate[n] = 0;
    g.on = false; // slows down instead of stopping dead
    W.wake();
  };
  // Toys.
  const some = n => Math.floor(Math.random() * n),
    randomQ = () => turn(unit([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), Math.random() * 3);
  const pop = b => {
    if (b && b.trail) for (const q of W.body(b)) q.size = time.paused ? 1 : Math.max(q.size, 0.3);
    return b;
  };
  const full = () => W.balls.filter(b => !b.foot).length > 260 && (toast('The room is full. Delete something first.'), true);
  // Puts a toy at the point x of a surface with the normal n, and selects it if it stays there.
  const put = (kind, x, n = [0, 0, 1]) => {
    if (full()) return;
    mark('', 'the new ' + THINGS[kind].name.toLowerCase());
    const z = tune.size,
      up = n[2] > 0.5;
    if (kind == 'jet') {
      const E = W.addEmitter({
        nozzle: true,
        at: add(x, n, 0.05),
        dir: n,
        every: 0.35,
        keep: 30,
        speed: 6,
        kind: tune.pour,
        size: 0.8 * z,
        spread: 0.1
      });
      select({ what: 'jet', E });
    } else if (kind == 'wheel')
      select({
        what: 'wheel',
        H: W.addWheel(
          add(x, n, 1),
          cam.f.map((v, i) => (i == 2 ? 0 : v)),
          6,
          0.76 * z
        )
      });
    else {
      const y = add(x, n, kind == 'chain' ? (up ? 2.6 * z : 0.1) : 0.42 * Math.max(0.5, z));
      touch(
        pop(W.spawn(kind, y, [0, 0, 0], { size: z, w: tune.weight, hue: some(view.HUE.length), Q: upright(kind, y) }))
      );
    }
    W.wake();
    adopt();
    refresh();
  };
  // Rotation of a toy put down. A domino turns its flat side towards the last domino, so that a row can fall. The first
  // one stands across the line of sight.
  const upright = (kind, x) => {
    if (kind != 'domino' && kind != 'person') return I;
    let d = kind == 'domino' ? cam.R : [-cam.f[1], cam.f[0], 0];
    const last = kind == 'domino' && W.balls.filter(b => b.kind == 'domino' && !b.gone).at(-1);
    if (last) {
      const e = add(x, W.centre(last), -1),
        r = Math.hypot(e[0], e[1]);
      if (r < 1.6 && r > 0.05) d = e;
    }
    return turn([0, 0, 1], Math.atan2(d[1], d[0]) - (kind == 'domino' ? Math.PI / 2 : 0));
  };
  const cloneBody = s => {
    if (full()) return;
    mark('', 'the copy');
    if (s.what == 'wheel') {
      const { c, u, n, R, m } = s.H;
      return select({ what: 'wheel', H: W.addWheel(add(c, [0.4, 0, 0.4]), u, n, R, { m }) });
    }
    if (s.what == 'jet') {
      const { id, ...o } = structuredClone(s.E);
      return select({ what: 'jet', E: W.addEmitter({ ...o, at: add(s.E.at, [0.5, 0, 0]) }) });
    }
    const by = new Map(),
      part = s.b.part && s.b.part + '+' + Math.random().toString(36).slice(2, 6),
      d = [reach(s) * 1.6 + 0.1, 0, 0.05];
    W.rearrange(s.b, (x, v, q) => {
      const { id, trail, x: _, v: __, hue, x0, w0, pend, run, v0, o: ___, new: ____, ...o } = q;
      by.set(q, W.ball(add(x, d), v, hue, { ...o, part: part || undefined, wire: false }));
      return [x, v];
    });
    for (const l of W.links.slice())
      if (by.has(l.a) && by.has(l.b))
        W.link(by.get(l.a), by.get(l.b), l.len, { ...l, a: by.get(l.a), b: by.get(l.b), w: [] });
    W.settle([...by.values()]);
    touch(by.get(s.b));
    select({ what: 'body', b: by.get(s.b) });
  };
  const erase = s => {
    if (!s || s.what == 'portal') return;
    mark('', 'deleting ' + nameOf(s));
    if (s.b) {
      const ids = new Set(W.body(s.b).map(q => q.id));
      W.remove(s.b);
      adopt(ids);
    }
    if (s.H) W.wheels = W.wheels.filter(H => H !== s.H);
    if (s.E) W.emitters = W.emitters.filter(E => E !== s.E);
    select(null);
  };
  // Throwing.
  let shots = 0;
  const muzzle = d => add(cam.at, d, Math.max(0.5, cam.dist - (time.paused ? 3 : 4.8)));
  const launch = (x, v) => {
    if (![...x, ...v].every(Number.isFinite)) return;
    mark('throw', 'the last throws');
    const n = tune.count;
    for (let i = 0; i < n; i++) {
      // several at once leave in a widening spiral
      const a = 2.4 * i,
        r = 0.15 * Math.sqrt(i / n),
        e = unit(cr(v, [0.3, 0.2, 1])),
        q = add(sc(e, r * Math.cos(a)), unit(cr(v, e)), r * Math.sin(a)),
        made = pop(
          W.spawn(tune.kind, add(x, q, 1.6), add(v, q, no(v)), {
            size: tune.size,
            w: tune.weight,
            hue: 1 + (shots++ % (view.HUE.length - 1)),
            free: true,
            thrown: true,
            Q: tune.kind == 'ball' ? I : randomQ()
          })
        );
      for (const b of W.body(made)) b.born = performance.now();
    }
    toast('');
  };
  // Throws the toy in hand towards a point of the screen, or puts it there if it is one that stays.
  const throwAt = (X, Y) => {
    const h = view.pick(X, Y, 0),
      [, d] = view.ray(X, Y),
      x = muzzle(d);
    if (THINGS[tune.kind].place) {
      const q = h.wall || h;
      return q.n ? put(tune.kind, q.y, q.n) : null;
    }
    let q = h.y,
      k = -1;
    const D = h.what == 'door' ? h : h.door;
    if (D) {
      // into the opening, with some distance from the rim
      k = D.k;
      const r = Math.hypot(D.p[0], D.p[1]),
        m = no(W.mouths[k].O) > 1 ? 0.4 : 0.6;
      q = r > m ? sc(D.p, m / r) : D.p;
    }
    launch(x, W.aim(x, q, k, tune.speed));
  };
  const hold = k => {
    tune.kind = k;
    if (!THINGS[k].place) tune.pour = k;
    refresh();
  };
  // Handles of the selected object, drawn on the second canvas.
  const G = $('g'),
    pen = G.getContext('2d'),
    AX = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ];
  let active = null; // the handle in use
  const handles = () => {
    if (!sel || (sel.what == 'body' && (sel.b.gone || !W.balls.includes(sel.b)))) return [];
    const c = centre(sel),
      s = view.toScreen(c);
    if (s[2] < 0.15) return [];
    const px = s[2] / view.foc(),
      out = [];
    if (exact && sel.what == 'portal')
      AX.forEach((a, i) => {
        const L = 62 * px,
          e = view.toScreen(add(c, a, L)),
          b = view.toScreen(add(c, a, 14 * px));
        if (Math.hypot(e[0] - s[0], e[1] - s[1]) > 14)
          out.push({ kind: 'move', i, a, pts: [b, e], per: [(e[0] - s[0]) / L, (e[1] - s[1]) / L] });
      });
    if (turning) {
      const r = Math.max(sel.what == 'portal' ? 1.18 : reach(sel) + 14 * px, 46 * px);
      AX.forEach((a, i) => {
        const u = AX[(i + 1) % 3],
          v = AX[(i + 2) % 3],
          pts = [];
        for (let j = 0; j <= 48; j++) {
          const t = (j * TAU) / 48,
            q = add(sc(u, r * Math.cos(t)), v, r * Math.sin(t));
          pts.push([...view.toScreen(add(c, q)), dot(q, cam.f) < 0.02 * r]);
        }
        out.push({ kind: 'turn', i, a, pts, s });
      });
    }
    return out;
  };
  const LETTER = ['X', 'Y', 'Z'];
  // The portals on the straight way from the camera to x.
  const doorsTo = x => {
    const L = [],
      n = Math.ceil(no(add(x, cam.at, -1)) / 0.3);
    let a = cam.at,
      d = sc(add(x, a, -1), 1 / n);
    for (let i = 0; i < n; i++) {
      let b = add(a, d);
      for (const k of W.cross(a, b)) {
        L.push(k);
        b = W.pass(k, b);
        d = W.passDir(k, d);
      }
      a = b;
    }
    return L.join();
  };
  const drawHandles = () => {
    const [w, h] = view.size(),
      d = Math.min(2, devicePixelRatio || 1);
    if (G.width != Math.round(w * d) || G.height != Math.round(h * d)) {
      G.width = Math.round(w * d);
      G.height = Math.round(h * d);
    }
    pen.setTransform(d, 0, 0, d, 0, 0);
    pen.clearRect(0, 0, w, h);
    pen.lineCap = pen.lineJoin = 'round';
    const lineTo = (pts, col, wd, dash = []) => {
      pen.setLineDash(dash);
      pen.beginPath();
      pts.forEach((p, i) => (i && !p.skip ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1])));
      pen.strokeStyle = '#0d1315b0';
      pen.lineWidth = wd + 2.5;
      pen.stroke();
      pen.strokeStyle = col;
      pen.lineWidth = wd;
      pen.stroke();
      pen.setLineDash([]);
    };
    const say = (t, x, y, col = '#f4eedd') => {
      pen.font = '600 14px Inter, system-ui, sans-serif';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.lineWidth = 4;
      pen.strokeStyle = '#0d1315d0';
      pen.strokeText(t, x, y);
      pen.fillStyle = col;
      pen.fillText(t, x, y);
    };
    // speeds in percent of the speed of the orange portal, while it moves down and after its stop
    if (scene.percent && W.mouths[0].V[2] < 0.05 && W.mouths[0].motion.prog) {
      const label = (x, v) => {
        const s = view.toScreen(x);
        if (s[2] > 0.3) say(Math.round(100 * v) + '%', s[0] + 26, s[1] - 12, '#fff');
      };
      const g = W.mouths[0],
        full = scene.percent * (g.motion.pace ?? 1) * W.speed; // speed of the portal before it brakes
      label(add(g.c, cam.R, 1.15), no(g.V) / full);
      if (W.emitters.some(e => e.shape)) {
        const s = view.toScreen(add(g.c, cam.U, -0.5));
        say(W.bend ? 'half-sphere' : 'flat', s[0], s[1] + 22, '#fff');
      }
      for (const b of W.balls) {
        if (b.gone || b.thrown || (b.part && W.body(b)[0] !== b)) continue;
        // a thing can be seen directly or through a portal
        const c = W.centre(b),
          B = W.body(b),
          speed = no(
            sc(
              B.reduce((a, q) => add(a, W.room(q)[1]), [0, 0, 0]),
              1 / B.length
            )
          ),
          halfThrough = b.part && W.halfway(b),
          w = halfThrough ? null : [[], [0], [1]].find(w => doorsTo(W.seen(w, c)) == w.join());
        if (w) label(add(W.seen(w, c), cam.R, b.part ? 0.32 : b.r), speed / full);
      }
    }
    // the straight way out of the blue portal, and the angle of each thing to it
    if (scene.angle) {
      const m = W.mouths[1],
        n = [m.Q[2], m.Q[5], m.Q[8]],
        a = view.toScreen(m.c),
        gone = W.balls.filter(b => b.laps && !b.thrown && !b.gone && (!b.part || W.body(b)[0] === b));
      for (const b of gone) {
        const B = W.body(b),
          c = W.centre(b),
          v = sc(
            B.reduce((s, q) => add(s, W.room(q)[1]), [0, 0, 0]),
            1 / B.length
          );
        if (W.halfway(b) || no(v) < 0.2 || no(add(c, m.c, -1)) > 5) continue;
        const e = sc(n, Math.sign(dot(v, n))),
          s = view.toScreen(add(c, cam.R, 0.4)),
          z = view.toScreen(add(m.c, e, 3.4));
        pen.setLineDash([6, 7]);
        pen.beginPath();
        pen.moveTo(a[0], a[1]);
        pen.lineTo(z[0], z[1]);
        pen.strokeStyle = '#f4eeddb0';
        pen.lineWidth = 2;
        pen.stroke();
        pen.setLineDash([]);
        say(
          Math.round((Math.acos(Math.min(1, dot(v, e) / no(v))) * 180) / Math.PI) + '° off straight',
          Math.min(s[0] + 56, view.size()[0] - 62),
          s[1] - 34,
          '#fff'
        );
      }
    }
    if (spot) {
      pen.beginPath();
      pen.arc(spot[0], spot[1], 9, 0, TAU);
      pen.strokeStyle = '#d4ff3a';
      pen.lineWidth = 2;
      pen.stroke();
    }
    if (!sel) return;
    const H = handles(),
      c = centre(sel),
      s = view.toScreen(c),
      busy = active || dragging();
    if (s[2] < 0.15) return;
    // distance to the floor
    const f = view.toScreen([c[0], c[1], -W.ROOM[2]]);
    if (f[2] > 0.2 && busy) {
      pen.globalAlpha = 0.6;
      lineTo([s, f], '#f4eedd', 1, [2, 5]);
      pen.globalAlpha = 1;
    }
    // how fast it moves
    const speed = no(sel.what == 'portal' ? W.mouths[sel.k].V : sel.what == 'body' ? sel.b.v : [0, 0, 0]);
    if (speed > 0.05 && !busy) {
      const low = view.toScreen(add(c, cam.U, -reach(sel)));
      say('speed ' + speed.toFixed(2), low[0], low[1] + 18);
    }
    if (sel.what == 'portal') spinSign(lineTo, s);
    for (const q of H) {
      const on = active && active.i == q.i && active.kind == q.kind,
        col = on ? '#d4ff3a' : '#f4eedd';
      pen.globalAlpha = busy && !on ? 0.25 : 1;
      if (q.kind == 'move') {
        const [b, e] = q.pts,
          a = Math.atan2(e[1] - b[1], e[0] - b[0]);
        lineTo([b, e], col, 2.5);
        pen.beginPath();
        pen.moveTo(e[0] + 10 * Math.cos(a), e[1] + 10 * Math.sin(a));
        pen.lineTo(e[0] + 7 * Math.cos(a + 2.2), e[1] + 7 * Math.sin(a + 2.2));
        pen.lineTo(e[0] + 7 * Math.cos(a - 2.2), e[1] + 7 * Math.sin(a - 2.2));
        pen.closePath();
        pen.fillStyle = col;
        pen.fill();
        say(LETTER[q.i], e[0] + 22 * Math.cos(a), e[1] + 22 * Math.sin(a), col);
      } else {
        const frontal = q.pts.map((p, i) =>
          Object.assign(p.slice(), { skip: !(p[3] && q.pts[Math.max(0, i - 1)][3]) })
        );
        pen.globalAlpha *= 0.3;
        lineTo(q.pts, col, 1.5);
        pen.globalAlpha /= 0.3;
        lineTo(frontal, col, 2.5);
        const front = q.pts.filter(p => p[3]),
          k = front[Math.floor(front.length * [0.3, 0.5, 0.7][q.i])];
        if (k) {
          pen.beginPath();
          pen.arc(k[0], k[1], 6, 0, TAU);
          pen.fillStyle = col;
          pen.fill();
          const L = Math.hypot(k[0] - s[0], k[1] - s[1]) || 1;
          say(LETTER[q.i], k[0] + ((k[0] - s[0]) / L) * 17, k[1] + ((k[1] - s[1]) / L) * 17, col);
        }
      }
    }
    pen.globalAlpha = 1;
    if (active && active.say) say(active.say, s[0], s[1] - 30, '#d4ff3a');
  };
  // Curved arrow around the axis of a spinning portal, pointing the way it turns.
  const spinSign = (lineTo, s) => {
    const g = W.mouths[sel.k],
      n = ['wheel', 'tumble', 'turn'].find(n => g.motion[n]);
    if (!n || turning) return;
    const Q = g.Q,
      col = i => [Q[i], Q[3 + i], Q[6 + i]],
      a = n == 'wheel' ? col(2) : n == 'tumble' ? col(0) : [0, 0, 1],
      u = unit(cr(a, Math.abs(dot(a, cam.f)) > 0.9 ? cam.U : cam.f)),
      v = cr(a, u),
      way = Math.sign(g.motion[n]),
      at = t => view.toScreen(add(g.c, add(sc(u, 1.25 * Math.cos(t)), v, 1.25 * Math.sin(t)))),
      pts = [];
    // the half in front of the camera
    const mid = Math.atan2(-dot(v, cam.f), -dot(u, cam.f));
    for (let i = 0; i <= 20; i++) pts.push(at(mid + way * (i / 20 - 0.5) * 1.6));
    if (pts.some(p => p[2] < 0.1)) return;
    lineTo(pts, '#d4ff3a', 2.5);
    const [b, e] = [pts[18], pts[20]],
      t = Math.atan2(e[1] - b[1], e[0] - b[0]);
    for (const o of [2.5, -2.5])
      lineTo([e, [e[0] + 11 * Math.cos(t + o), e[1] + 11 * Math.sin(t + o)]], '#d4ff3a', 2.5);
  };
  const near = (p, pts) => {
    let m = 1e9;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]],
        ex = b[0] - a[0],
        ey = b[1] - a[1],
        t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1)));
      m = Math.min(m, Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey));
    }
    return m;
  };
  const grabHandle = (X, Y, slack) => {
    let best = null,
      m = slack;
    for (const q of handles()) {
      const d =
        q.kind == 'turn'
          ? near(
              [X, Y],
              q.pts.filter(p => p[3])
            ) + 1
          : near([X, Y], q.pts);
      if (d < m) {
        m = d;
        best = q;
      }
    }
    return best;
  };
  const shiftBody = (s, d) => {
    if (s.what == 'wheel') s.H.c = add(s.H.c, d);
    else if (s.what == 'jet') s.E.at = add(s.E.at, d);
    else {
      W.rearrange(s.b, x => [add(x, d), [0, 0, 0]]);
      for (const q of W.body(s.b)) q.trail = [];
      W.wake();
    }
  };
  const turnThing = (s, R, o) => {
    if (s.what == 'wheel') for (const n of ['u', 'p', 'q']) s.H[n] = mv(R, s.H[n]);
    else if (s.what == 'jet') s.E.dir = mv(R, s.E.dir);
    else {
      W.whirl(s.b, o, true);
      for (const q of W.body(s.b)) q.v = [0, 0, 0];
    }
  };
  // Fingers and mouse.
  const pts = new Map(),
    keys = new Set();
  let hover = null,
    press = null;
  const dragging = () => [...pts.values()].some(p => p.job == 'drag');
  // Point of a finger while dragging. The finger moves in an upright plane facing the camera: down on the screen is down
  // in the room. Seen from steeply above, it moves in a level plane. Through a portal, the plane faces the camera.
  const under = p => {
    const n = p.w.length ? cam.f : p.flat ? [0, 0, -1] : unit([cam.f[0], cam.f[1], 0]),
      [o, d] = view.ray(p.X, p.Y),
      k = dot(d, n),
      t = (dot(add(p.plane, o, -1), n) + p.depth) / k;
    return add(o, d, k > 0.02 && t > 0.1 && t < 40 ? t : 40);
  };
  // Where the line of sight to c leaves the room, `m` before the wall. Returns the point and the wall.
  const ending = (c, m) => {
    let t = 1,
      d = -1;
    for (let i = 0; i < 3; i++) {
      const L = W.ROOM[i] - m,
        s = Math.sign(c[i]);
      if (Math.abs(c[i]) <= L) continue;
      const u = (s * L - cam.at[i]) / (c[i] - cam.at[i]);
      if (u > 0 && u < t) {
        t = u;
        d = i;
      }
    }
    const x = add(cam.at, add(c, cam.at, -1), t);
    return {
      x: x.map((v, i) => Math.max(m - W.ROOM[i], Math.min(W.ROOM[i] - m, v))),
      d,
      s: d < 0 ? 0 : Math.sign(c[d])
    };
  };
  const beginDrag = p => {
    const h = p.hit;
    mark('', 'moving ' + nameOf(keyOf(h)));
    document.body.classList.add('dragging');
    // dragging never opens the panel. If it is open, it shows the thing under the finger
    if (panel == 'object') {
      sel = keyOf(h);
      show('object');
    }
    p.job = 'drag';
    p.depth = 0;
    p.flat = Math.abs(cam.f[2]) > 0.85;
    p.plane = h.x;
    p.w = h.w.slice();
    p.from = h.y;
    buzz(8);
    if (h.what == 'ring') {
      const g = W.mouths[h.k];
      g.dragged = true;
      p.c0 = g.goal.c.slice();
      p.Q0 = g.goal.Q.slice();
      p.off = g.motion.orbit ? [0, 0, 0] : add(g.c, g.T.c, -1); // the motion moves it away from its place
      p.stuck = null;
    } else if (h.what == 'ball') W.hold(p.id, h.b, h.x, h.w);
    else p.c0 = centre(keyOf(h)).slice();
  };
  const drag = p => {
    const h = p.hit,
      x = under(p);
    if (h.what == 'ball') {
      // a body follows the finger along the floor and the walls
      W.moveHand(p.id, p.w.length ? x : ending(x, Math.min(1.5, h.b.r + 0.02)).x);
      if (time.paused) {
        // while time stands still, the body moves directly
        const H = W.hands.get(p.id);
        if (H) shiftBody({ what: 'body', b: h.b }, add(W.along(W.out(h.b.x), W.along(H.w, H.raw)), W.room(h.b)[0], -1));
      }
      return;
    }
    let d = add(W.along(p.w, x), p.from, -1);
    if (h.what != 'ring') {
      const s = keyOf(h);
      shiftBody(s, add(add(p.c0, d), centre(s), -1));
      return;
    }
    const g = W.mouths[h.k];
    if (g.motion.orbit) d = tv(turn([0, 0, 1], g.at.orbit), d);
    let c = add(p.c0, d),
      wall = null;
    // at a wall the portal turns flat, sticks to it and slides along it
    if (!g.motion.orbit && !keys.has('Alt') && !p.w.length) {
      const at = ending(add(c, p.off), p.stuck ? 0.75 : 0.4);
      if (at.d >= 0) {
        wall = { i: at.d, s: at.s };
        c = add(ending(add(c, p.off), flat).x, p.off, -1);
      }
    }
    const id = wall ? wall.s * (wall.i + 1) : null;
    if (id != p.stuck) {
      p.stuck = id;
      if (wall && (g.motion.prog || (g.motion.amp && g.motion.slide))) {
        // on a wall it stays
        p.c0 = add(p.c0, p.off);
        p.off = [0, 0, 0];
        halt(h.k);
        g.dragged = true;
      }
      if (!wall) g.goal.Q = p.Q0.slice();
      buzz(14);
    }
    if (wall)
      onWall(
        h.k,
        add(c, p.off),
        [0, 1, 2].map(i => (i == wall.i ? -wall.s : 0))
      );
    else shiftPortal(h.k, c);
  };
  const useHandle = p => {
    if (!sel || p.far < 3) return;
    const q = p.handle;
    if (!p.marked) {
      p.marked = true;
      mark('', (q.kind == 'turn' ? 'turning ' : 'moving ') + nameOf(sel));
    }
    if (q.kind == 'move') {
      const L = q.per[0] ** 2 + q.per[1] ** 2;
      let t = ((p.X - p.x0) * q.per[0] + (p.Y - p.y0) * q.per[1]) / L;
      if (keys.has('Control')) t = Math.round(t * 4) / 4;
      if (sel.what == 'portal') shiftPortal(sel.k, add(p.c0, q.a, t));
      else shiftBody(sel, add(add(p.c0, q.a, t), centre(sel), -1));
      active.say = LETTER[q.i] + ' ' + centre(sel)[q.i].toFixed(2);
      return;
    }
    // angle around the centre on the screen
    const a = Math.atan2(-(p.Y - q.s[1]), p.X - q.s[0]);
    let e = a - p.a;
    e -= TAU * Math.round(e / TAU);
    p.a = a;
    p.sum += e * (dot(q.a, cam.f) < 0 ? 1 : -1);
    const snap = Math.PI / 12,
      near15 = Math.round(p.sum / snap) * snap,
      want = keys.has('Control') || Math.abs(p.sum - near15) < 0.05 ? near15 : p.sum,
      R = turn(q.a, want - p.done);
    if (sel.what == 'portal') turnPortal(sel.k, R);
    else turnThing(sel, R, sc(q.a, want - p.done));
    p.done = want;
    active.say = Math.round((want * 180) / Math.PI) + '°';
  };
  const openMenu = (X, Y) => {
    const h = view.pick(X, Y, touchy ? 20 : 8),
      s = keyOf(h);
    if (s) return select(s);
    const q = h.wall || h,
      n = q.n;
    if (!n) return;
    const m = $('menu'),
      portal = k => {
        mark('', 'moving the ' + NAME[k]);
        halt(k);
        onWall(k, q.y, n);
        W.jump(k);
        view.newRoom();
        select({ what: 'portal', k });
      };
    const items = [
      ['ring', 'Orange portal here', () => portal(0), 'var(--orange)'],
      ['ring', 'Blue portal here', () => portal(1), 'var(--blue)'],
      [tune.kind, THINGS[tune.kind].name + ' here', () => put(tune.kind, q.y, n)],
      ['eye', 'Center the view here', () => glideTo(q.y)]
    ];
    if (W.balls.length + W.wheels.length + W.emitters.length) items.push(['bin', 'Clear the room', clear]);
    m.replaceChildren(
      ...items.map(([i, t, f, col]) => {
        const v = icon(i);
        if (col) v.style.color = col;
        return el(
          'button',
          {
            type: 'button',
            role: 'menuitem',
            className: f == clear ? 'last' : '',
            onclick: () => (closeMenu(), f(), refresh())
          },
          v,
          t
        );
      })
    );
    m.hidden = false;
    // the finger that opened the menu must not press a button in it
    m.classList.toggle('wait', pts.size > 0);
    spot = [X, Y];
    const r = m.getBoundingClientRect(),
      [w, H] = view.size(),
      above = Y - r.height - 28;
    m.style.left =
      Math.max(
        8,
        Math.min(w - r.width - 8, touchy ? X - r.width / 2 : X + r.width + 24 > w ? X - r.width - 12 : X + 12)
      ) + 'px';
    m.style.top = Math.max(8, Math.min(H - r.height - 8, touchy ? (above > 8 ? above : Y + 36) : Y - 16)) + 'px';
    buzz(12);
  };
  const clear = () => {
    mark('', 'clearing the room');
    const ids = new Set(W.balls.map(b => b.id));
    for (const b of W.balls) b.gone = !b.foot;
    W.wheels = [];
    W.emitters = [];
    W.unstring();
    select(null);
    adopt(ids);
  };
  let spot = null;
  const closeMenu = () => {
    spot = null;
    const open = !$('menu').hidden;
    $('menu').hidden = true;
    return open;
  };
  const freeze = b => {
    mark();
    const on = !b.pin;
    for (const q of b.soft ? [b] : W.body(b)) {
      q.pin = on;
      q.v = [0, 0, 0];
      q.fresh = true;
    }
    W.wake();
  };
  // a press on any button closes an open menu
  addEventListener('pointerdown', e => $('menu').contains(e.target) || e.target == cv || closeMenu(), true);
  cv.onpointerdown = e => {
    e.preventDefault();
    cv.focus({ preventScroll: true });
    wakeSound();
    if (closeMenu() && e.button != 2) return;
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {}
    const touch = e.pointerType != 'mouse',
      p = {
        id: e.pointerId,
        X: e.clientX,
        Y: e.clientY,
        x0: e.clientX,
        y0: e.clientY,
        t: performance.now(),
        far: 0,
        touch,
        button: e.button,
        job: 'wait'
      };
    pts.set(p.id, p);
    stay();
    $('hint').classList.remove('on');
    const others = [...pts.values()].filter(q => q !== p);
    if (others.length) {
      // a second finger: moves the dragged thing in depth and turns it, or pans and zooms
      const first = others[0];
      clearTimeout(press);
      if (first.job == 'drag' || first.job == 'handle') p.job = 'help';
      else {
        first.job = p.job = 'pinch';
      }
      pair = null;
      return;
    }
    if (e.button == 2 || e.shiftKey) {
      p.job = 'pan';
      return;
    }
    if (e.button == 1) {
      p.job = 'look';
      return;
    }
    if (!e.altKey) {
      p.handle = grabHandle(p.X, p.Y, touch ? 24 : 11);
      if (p.handle) {
        p.job = 'handle';
        if (sel.what == 'portal') W.mouths[sel.k].dragged = true;
        p.c0 = (sel.what == 'portal' ? W.mouths[sel.k].goal.c : centre(sel)).slice();
        p.a = Math.atan2(-(p.Y - (p.handle.s || [0, 0])[1]), p.X - (p.handle.s || [0, 0])[0]);
        p.sum = p.done = 0;
        active = { ...p.handle, say: '' };
        buzz(8);
        return;
      }
      p.hit = view.pick(p.X, p.Y, touch ? 24 : 9);
    }
    if (touch)
      press = setTimeout(() => {
        // holding a thing does nothing, so there is time to think before dragging it
        if (p.job == 'wait' && p.far < 10 && pts.has(p.id) && !(p.hit && keyOf(p.hit))) {
          p.job = 'menu';
          openMenu(p.X, p.Y);
        }
      }, 430);
  };
  let pair = null;
  cv.onpointermove = e => {
    const l = e.getCoalescedEvents?.().at(-1) || e,
      p = pts.get(e.pointerId);
    if (!p) {
      if (e.pointerType == 'mouse')
        hover = { X: l.clientX, Y: l.clientY, stale: true, ...(hover && { what: hover.what, k: hover.k }) };
      return;
    }
    const dx = l.clientX - p.X,
      dy = l.clientY - p.Y;
    p.X = l.clientX;
    p.Y = l.clientY;
    p.far = Math.max(p.far, Math.hypot(p.X - p.x0, p.Y - p.y0));
    const L = [...pts.values()];
    if (p.job == 'pinch' || p.job == 'help' || (p.job == 'drag' && L.some(q => q.job == 'help'))) {
      if (L.length < 2) return;
      const [a, b] = L,
        q = {
          d: Math.hypot(a.X - b.X, a.Y - b.Y),
          a: Math.atan2(b.Y - a.Y, b.X - a.X),
          x: (a.X + b.X) / 2,
          y: (a.Y + b.Y) / 2
        };
      if (pair) {
        const twist = q.a - pair.a - TAU * Math.round((q.a - pair.a) / TAU);
        if (p.job != 'pinch') {
          const f = L.find(z => z.job == 'drag');
          if (f) {
            f.depth += (q.d - pair.d) * 0.012;
            if (f.hit.what == 'ring') {
              turnPortal(f.hit.k, turn(cam.f, twist));
              f.Q0 = mul(turn(cam.f, twist), f.Q0);
            }
            drag(f);
          }
        } else {
          view.zoom(pair.d / q.d);
          pan(q.x - pair.x, q.y - pair.y);
        }
      }
      pair = q;
      return;
    }
    if (p.job == 'wait' && p.far > (p.touch ? 8 : 4)) {
      clearTimeout(press);
      if (p.hit && keyOf(p.hit)) beginDrag(p);
      else p.job = 'look';
    }
    if (p.job == 'drag') drag(p);
    else if (p.job == 'handle') useHandle(p);
    else if (p.job == 'look') circle(dx, dy);
    else if (p.job == 'pan' && p.far > 4) pan(dx, dy);
  };
  const lift = (e, ok) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    pts.delete(e.pointerId);
    clearTimeout(press);
    pair = null;
    for (const q of pts.values()) if (q.job == 'pinch') q.job = 'look';
    document.body.classList.remove('dragging');
    for (const g of W.mouths) g.dragged = false;
    if (p.job == 'drag') W.letGo(p.id);
    if (p.job == 'menu') setTimeout(() => $('menu').classList.remove('wait'), 60);
    if (p.job == 'handle') active = null;
    if (p.job == 'drag' && p.hit.b) touch(p.hit.b);
    if (p.job == 'drag' || p.job == 'handle') {
      adopt();
      refresh();
    }
    if (!ok) return;
    if (p.button == 2 && p.far <= 4) return openMenu(p.X, p.Y);
    if (p.job != 'wait' || !p.hit) return;
    // a tap on something seen through a portal is a throw into this portal
    let s = p.hit.w.length ? null : keyOf(p.hit);
    // a second click at once throws again, even with the last ball still under the finger
    if (s && s.b && s.b.thrown && performance.now() - (s.b.born || 0) < 1500 && !sel) s = null;
    if (s) {
      // the panel of a thing opens with a double tap. Once it is open, a tap is enough for another thing
      const what = s.b || s.H || s.E || s.k,
        twice = select.last === what && performance.now() - (select.t || 0) < 450;
      select.last = what;
      select.t = performance.now();
      if (sel || twice) select(s);
    } else if (sel) select(null);
    else throwAt(p.X, p.Y);
  };
  cv.onpointerup = e => lift(e, true);
  cv.onpointercancel = e => lift(e, false);
  cv.oncontextmenu = e => e.preventDefault();
  cv.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode == 1 ? 24 : e.deltaMode == 2 ? 400 : 1),
        p = [...pts.values()].find(p => p.job == 'drag');
      if (p) {
        p.depth -= d * 0.004;
        drag(p);
      } else if (e.ctrlKey || !e.shiftKey) {
        stay();
        view.zoom(Math.exp(d * 0.0012));
      }
    },
    { passive: false }
  );
  // Camera.
  // A drag over the whole height of the picture is a full turn.
  const circle = (dx, dy) => {
    const k = TAU / view.size()[1];
    view.turn(-dx * k, dy * k);
  };
  // The point ahead stays under the finger.
  const pan = (dx, dy) => {
    const k = cam.dist / view.foc();
    if (!cam.ride) view.pan(-dx * k, dy * k);
  };
  // Moves the camera smoothly until it looks at the point c.
  const glideTo = (c, { yaw, pitch } = view.angles(), dist = cam.dist, time = 0.7) => {
    leave();
    const from = { c: view.ahead(), ...view.angles(), dist: cam.dist };
    yaw = from.yaw + yaw - from.yaw - TAU * Math.round((yaw - from.yaw) / TAU);
    glide = { t: 0, time, from, to: { c, yaw, pitch, dist, roll: 0 } };
  };
  const focus = s => (s ? glideTo(centre(s).slice(), undefined, Math.max(1.4, reach(s) * 3.6)) : glideHome());
  const home = s => {
    const [yaw, pitch, zoom] = s.view || [0.32, 0.44, 1];
    view.home(yaw, pitch, zoom * (innerHeight > innerWidth ? s.tall || 1 : 1), s.look);
  };
  const glideHome = time => {
    leave();
    const keep = { ...cam };
    home(scene);
    const c = view.ahead(),
      a = view.angles(),
      D = cam.dist;
    Object.assign(cam, keep);
    view.lens = scene.lens || 1;
    glideTo(c, a, D, time);
  };
  // Places that a portal passes during its motion.
  const route = k => {
    const g = W.mouths[k];
    if (!W.driven(k)) return [g.goal.c];
    const { at, rate, go } = g,
      m = g.motion;
    g.at = { ...at, amp: m.amp };
    g.rate = { ...rate, slide: m.slide, orbit: m.orbit };
    g.go = 1;
    const L = [];
    for (let i = 0; i < 40; i++) L.push(W.pose(k, i * 0.15).c);
    Object.assign(g, { at, rate, go });
    return L;
  };
  // The shift ends when the panel closes, so the camera stays where it was.
  const bring = () => {
    if (!sel || cam.ride || pts.size) return;
    const c = sel.what == 'portal' ? W.mouths[sel.k].goal.c : centre(sel),
      s = view.toScreen(c),
      [w, h] = view.size(),
      N = view.inset;
    if (s[2] < 0.3) return focus(sel);
    // its place on the screen without the shift, once the panel is open
    const L = (sel.what == 'portal' ? route(sel.k) : [c]).map(view.toScreen).filter(q => q[2] > 0.3),
      m = Math.min(110, w / 5),
      // the smallest shift that brings all places between a and b
      lim = (i, a, b) => {
        const lo = Math.min(...L.map(q => q[i])),
          hi = Math.max(...L.map(q => q[i])),
          by = i ? N.u : N.s + (N.right - N.r) / 2;
        if (hi - lo > b - a) return (a + b - lo - hi) / 2 + by;
        return Math.max(a - lo + by, Math.min(b - hi + by, 0));
      },
      low = !$('panel').hidden && !wide.matches && h >= 500 ? $('panel').getBoundingClientRect().y : h - 80;
    N.side = lim(0, cover.left + m, w - N.right - cover.right - m);
    N.up = lim(1, 130, low - 95);
  };
  // Flies straight through portal k, comes out of the other one and moves back until the whole room is in view.
  const goThrough = k => {
    const g = W.mouths[k],
      n = [g.Q[2], g.Q[5], g.Q[8]],
      d = add(g.c, cam.at, -1),
      flat = dot(unit(d), n),
      // seen from the side, it first moves in front of the opening
      e = Math.abs(flat) < 0.4 ? add(sc(n, flat > 0 ? 1.8 : -1.8), d, 1.2 / no(d)) : d;
    glideTo(g.c, { yaw: Math.atan2(-e[0], e[1]), pitch: Math.asin(-e[2] / no(e)) }, no(e), 0.6);
    glide.then = () => {
      cam.loose = true;
      glide = { t: 0, to: k, left: 30 };
    };
  };
  // One step of the flight. After the opening it goes on for a short way.
  const flight = dt => {
    const d = add(W.mouths[glide.to].c, cam.at, -1),
      L = no(d),
      behind = glide.left < 1;
    if (!behind) {
      cam.dist = Math.max(2, L);
      if (L > 0.4) view.face(unit(d)); // the portal can move meanwhile
    }
    const step = Math.min(glide.left, dt * (behind ? 2.4 : Math.max(2.4, Math.min(8, 2.6 * L))));
    glide.left -= step;
    if (view.fly(sc(cam.f, step))) {
      buzz(10);
      glide.left = 0.8;
    }
    if (glide.left <= 0 || glide.t > 6) glideHome(1.4);
  };
  const glideOn = dt => {
    if (!glide) return;
    glide.t += dt;
    if (glide.left) return flight(dt);
    const { from, to, then } = glide,
      u = smooth(glide.t / glide.time),
      at = n => from[n] + (to[n] - from[n]) * u;
    view.stand(add(sc(from.c, 1 - u), to.c, u), at('yaw'), at('pitch'), at('dist'), at('roll'));
    if (u < 1) return;
    glide = null;
    then?.();
  };
  // Circles around the thing b while it moves.
  const ride = b => {
    select(null);
    glide = null;
    view.ride(b, 2.2);
    $('leave').hidden = false;
  };
  // Stops following a thing, or flying, at once.
  const leave = () => {
    cam.ride = null;
    cam.loose = false;
    $('leave').hidden = true;
  };
  // The same, and the camera circles around the place ahead of it, if it looks into the room.
  const land = () => {
    leave();
    if (!view.settle()) glideHome();
  };
  $('leave').onclick = land;
  // Stops a movement of the camera where it is.
  const stay = () => {
    glide = null;
    if (cam.loose && !cam.ride) land();
  };
  // Time.
  const setPaused = on => {
    time.paused = on;
    if (!on && time.at >= 0) {
      time.past.length = time.at + 1;
      time.at = -1;
    }
    dress();
  };
  const oneStep = () => {
    if (!time.paused) setPaused(true);
    tick(1 / 60);
    refresh();
  };
  const STEP = 1 / 60;
  const tick = (h, n) => {
    W.step(h, n);
    time.next -= h;
    if (time.next <= 0) {
      time.next = 0.1;
      time.past.push(W.save());
      if (time.past.length > 200) time.past.shift();
    }
  };
  // Goes back to a moment of the last 20 seconds.
  const rewind = i => {
    if (!time.past.length) return;
    if (time.at < 0) time.past.push(W.save());
    i = Math.max(0, Math.min(time.past.length - 1, i));
    time.at = i;
    time.paused = true;
    W.load(time.past[i]);
    same();
    if (cam.ride) {
      cam.ride = W.balls.find(b => b.id == cam.ride.id) || null;
      if (!cam.ride) land();
    }
    view.newRoom();
    dress();
  };
  // Panels.
  let panel = null,
    fold = true, // on a phone, the panel of a thing shows only its first row until it is opened
    live = []; // functions showing the current values
  const refresh = () => {
    if (panel == 'object' && !sel) return show(null);
    for (const f of live) f();
    $('halt').hidden = !(panel == 'object' && sel.what == 'portal' && W.driven(sel.k));
    dress();
  };
  const NUM = v =>
    (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2))
      .replace(/(\.\d*?)0+$/, '$1')
      .replace(/\.$/, '')
      .replace(/^-0$/, '0');
  let busyRow = null;
  // A slider with a number to type. `def` is the usual value, marked on the track.
  const row = o => {
    const { name, get, set, min, max, step = (max - min) / 200, def, log, unit: u = '', note } = o,
      to = v => (log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min)),
      back = t => (log ? min * (max / min) ** t : min + t * (max - min)),
      range = el('input', { type: 'range', min: 0, max: 1000, step: 1, 'aria-label': name }),
      track = el('div', { className: 'track' }, range),
      box = el('input', { type: 'text', inputMode: 'decimal', 'aria-label': name + ', value', spellcheck: false }),
      e = el('div', { className: 'row' }, el('span', {}, name), box, track);
    let first = true;
    const show1 = () => {
      const v = get();
      if (document.activeElement !== box) box.value = o.zero && !v ? o.zero : NUM(v) + u;
      if (busyRow !== range || o.follow) range.value = to(Math.max(min, Math.min(max, v))) * 1000;
    };
    const put = v => {
      if (first && !o.quiet) mark('row' + name, name.toLowerCase());
      first = false;
      set(v);
      W.wake();
      show1();
      dress();
    };
    const slide = t => {
      t = Math.max(0, Math.min(1, t));
      range.value = t * 1000;
      let v = back(t);
      // sticks to the usual value and to zero
      for (const s of [def, 0]) if (s != null && s >= min && s <= max && Math.abs(to(s) - t) < 0.013) v = s;
      if (v !== def && v !== 0) v = log ? +v.toPrecision(2) : Math.round(v / step) * step;
      put(v);
    };
    const end = () => {
      busyRow = null;
      first = true;
      o.after?.();
      refresh();
    };
    if (def != null) track.style.setProperty('--d', to(def) * 100 + '%');
    range.oninput = () => {
      busyRow = range;
      slide(range.value / 1000);
    };
    range.onchange = end;
    // A finger has to move sideways before the slider follows, so that scrolling the panel changes nothing.
    let d = null;
    const at = x => {
      const r = track.getBoundingClientRect();
      return (x - r.x - 11) / (r.width - 22);
    };
    track.onpointerdown = ev => {
      d = {
        x: ev.clientX,
        y: ev.clientY,
        on: ev.pointerType == 'mouse',
        off: to(Math.max(min, Math.min(max, get()))) - at(ev.clientX)
      };
      // on the knob the finger keeps its place, elsewhere the knob jumps to the finger
      if (Math.abs(d.off) * track.clientWidth > 24) d.off = 0;
      if (!d.on) return;
      track.setPointerCapture(ev.pointerId);
      busyRow = range;
      slide(at(ev.clientX) + d.off);
    };
    track.onpointermove = ev => {
      if (!d) return;
      if (!d.on && Math.abs(ev.clientX - d.x) > 5) {
        d.on = true;
        busyRow = range;
        track.setPointerCapture(ev.pointerId);
      }
      if (d.on) slide(at(ev.clientX) + d.off);
    };
    track.onpointerup = ev => {
      if (d && !d.on) slide(at(ev.clientX));
      d = null;
      end();
    };
    track.onpointercancel = () => {
      if (d && d.on) end();
      d = null;
    };
    box.onfocus = () => {
      box.value = NUM(get());
      box.select();
    };
    box.onchange = () => {
      const v = parseFloat(box.value.replace(',', '.'));
      if (isFinite(v)) put(v);
      box.blur();
      end();
    };
    box.onblur = show1;
    live.push(show1);
    show1();
    return note ? el('div', {}, e, el('p', { className: 'note' }, note)) : e;
  };
  const toggle = ({ name, get, set, note, quiet }) => {
    const b = el('button', { type: 'button', className: 'tog' }, el('span', {}, name), el('u')),
      f = () => b.setAttribute('aria-pressed', !!get());
    b.onclick = () => {
      if (!quiet) mark('', name.toLowerCase());
      set(!get());
      W.wake();
      refresh();
    };
    live.push(f);
    f();
    return note ? el('div', {}, b, el('p', { className: 'note' }, note)) : b;
  };
  // One choice out of several.
  const chips = (what, list, get, set) => {
    const box = el('div', { className: 'set' });
    for (const [label, v] of list) {
      const b = el('button', { type: 'button' }, label),
        f = () => b.setAttribute('aria-pressed', get() == v);
      b.onclick = () => {
        mark('', what);
        set(v);
        W.wake();
        refresh();
      };
      live.push(f);
      f();
      box.append(b);
    }
    return box;
  };
  // Buttons: label, action, icon, and optionally `on` (pressed) and `when` (shown).
  const buttons = list => {
    const box = el('div', { className: 'set' });
    for (const [label, act, i, { on, when, colour } = {}] of list) {
      const s = i && icon(i),
        b = el('button', { type: 'button', onclick: () => (act(), refresh()) }, s, label),
        f = () => {
          if (on) b.setAttribute('aria-pressed', !!on());
          if (when) b.hidden = !when();
        };
      if (colour) s.style.color = colour;
      if (on || when) live.push(f);
      f();
      box.append(b);
    }
    return box;
  };
  const head = t => el('h3', {}, t);
  // Toys. A tap takes a toy in hand, dragging it into the room puts it there.
  const things = box => {
    const g = el('div', { className: 'things' });
    for (const k in THINGS) {
      const b = el(
          'button',
          { type: 'button', title: 'Click to choose this toy, or drag it into the room' },
          icon(k),
          THINGS[k].name
        ),
        f = () => b.setAttribute('aria-pressed', tune.kind == k),
        ghost = $('ghost');
      live.push(f);
      f();
      let d = null;
      const end = () => {
        d = null;
        ghost.hidden = true;
      };
      b.onpointerdown = e => {
        e.preventDefault();
        try {
          b.setPointerCapture(e.pointerId);
        } catch {}
        d = { X: e.clientX, Y: e.clientY };
      };
      b.onpointermove = e => {
        if (!d || (!d.out && Math.hypot(e.clientX - d.X, e.clientY - d.Y) < 12)) return;
        if (!d.out) ghost.replaceChildren(icon(k));
        d.out = true;
        ghost.hidden = false;
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
      };
      b.onpointerup = e => {
        if (!d) return;
        const out = d.out;
        end();
        if (!out) {
          hold(k);
          if (!wide.matches) show(null);
          // once: these toys are put on a surface and not thrown
          if (THINGS[k].place && !read('placed', 0)) {
            write('placed', 1);
            toast((touchy ? 'Tap' : 'Click') + ' the floor or a wall to put it there.', 3000);
          }
          return;
        }
        if (![cv, G].includes(document.elementFromPoint(e.clientX, e.clientY))) return;
        const h = view.pick(e.clientX, e.clientY - (e.pointerType == 'mouse' ? 0 : 40), 0),
          q = h.wall || h;
        if (q.n) put(k, q.y, q.n);
      };
      b.onpointercancel = end;
      b.onkeydown = e => e.key == 'Enter' && hold(k);
      g.append(b);
    }
    box.append(g);
  };
  // The four tabs of the settings.
  const toysPanel = body => {
    if (!wide.matches) things(body);
    if (!THINGS[tune.kind].place)
      body.append(
        row({
          name: 'Throw speed',
          min: 1,
          max: 30,
          log: 1,
          def: 8,
          get: () => tune.speed,
          set: v => write('force', (tune.speed = v)),
          quiet: 1
        })
      );
    body.append(
      row({
        name: 'Size',
        min: 0.3,
        max: 4,
        def: 1,
        log: 1,
        get: () => tune.size,
        set: v => (tune.size = v),
        quiet: 1
      }),
      row({
        name: 'Weight',
        min: 0.05,
        max: 50,
        def: 1,
        log: 1,
        get: () => tune.weight,
        set: v => (tune.weight = v),
        quiet: 1
      }),
      row({
        name: 'Toys per throw',
        min: 1,
        max: 30,
        step: 1,
        def: 1,
        get: () => tune.count,
        set: v => (tune.count = Math.round(v)),
        quiet: 1
      })
    );
  };
  const roomPanel = body => {
    const add = (...L) => body.append(...L);
    add(
      row({
        name: 'Gravity',
        min: -12,
        max: 12,
        step: 0.1,
        def: 3,
        get: () => dot(W.G, down),
        set: v => (W.G = sc(down, v))
      }),
      chips(
        'the direction of gravity',
        [
          ['Down', 0],
          ['Left', 1],
          ['Right', 2],
          ['Away', 3],
          ['Towards you', 4]
        ],
        () => FALL.findIndex(v => dot(v, down) > 0.99),
        i => {
          const m = dot(W.G, down) || 3;
          down = FALL[i].slice();
          W.G = sc(down, m);
        }
      )
    );
    if (touchy) add(toggle({ name: 'Gravity follows the tilt of the phone', get: () => tune.tilt, set: setTilt }));
    add(
      row({
        name: 'Bounce',
        min: 0,
        max: 1.15,
        step: 0.01,
        def: 0.75,
        get: () => W.wall,
        set: v => {
          W.wall = v;
          W.bounce = Math.min(1, v * 1.27);
        },
        note: 'Above 1, things leave a wall faster than they hit it.'
      }),
      row({ name: 'Air resistance', min: 0, max: 4, step: 0.02, def: 0, get: () => W.air, set: v => (W.air = v) }),
      row({
        name: 'Speed of time',
        min: 0.02,
        max: 5,
        def: 1,
        log: 1,
        unit: '×',
        get: () => time.rate,
        set: v => (time.rate = Math.max(0.02, Math.min(8, v))),
        quiet: 1
      }),
      row({
        name: 'Size of the room',
        min: 0.7,
        max: 3,
        def: 1,
        log: 1,
        get: () => W.ROOM[2] / ROOM0[2],
        set: v => {
          ROOM0.forEach((r, i) => (W.ROOM[i] = r * v));
          for (const g of W.mouths) g.goal.c = inRoom(g.goal.c);
          view.wake();
        }
      })
    );
  };
  const portalsPanel = body =>
    body.append(
      buttons(
        [0, 1].map(k => [
          ['Orange portal', 'Blue portal'][k],
          () => {
            fold = false;
            select({ what: 'portal', k });
          },
          'ring',
          { colour: ['var(--orange)', 'var(--blue)'][k] }
        ])
      ),
      el('p', { className: 'note' }, 'Choose a portal to change its motion, its spin and its place.'),
      head('Both portals'),
      toggle({
        name: 'Gravity goes through',
        get: () => W.calm,
        set: v => (W.calm = v),
        note: 'If this is off, gravity is the same everywhere, as in the Portal games.'
      }),
      row({
        name: 'Bulge',
        min: -1,
        max: 1,
        step: 0.05,
        def: 0,
        get: () => W.bend / (Math.PI / 2),
        set: v => {
          W.bend = (Math.PI / 2) * v;
          for (const e of W.emitters) e.shape = null;
        },
        note: 'At 0 the opening is flat, and at 1 it is a half-sphere. Things move the same way with both.'
      })
    );
  const viewPanel = body =>
    body.append(
      toggle({
        name: 'Arrows',
        get: () => view.arrows,
        set: setArrows,
        quiet: 1,
        note: 'The arrows show which way things fall. Red means a strong pull, and a dot means none.'
      }),
      buttons([
        ['Whole room', () => (show(null), glideHome()), 'again']
      ]),
      row({
        name: 'Trails',
        min: 0,
        max: 8,
        step: 0.1,
        def: 1,
        get: () => view.trail,
        set: v => {
          view.trail = v;
          W.long = Math.max(1, v);
        },
        quiet: 1
      }),
      row({
        name: 'Wide angle',
        min: 0.33,
        max: 3,
        def: 1,
        log: 1,
        unit: '×',
        get: () => 1 / view.lens,
        set: v => (view.lens = 1 / v),
        quiet: 1
      }),
      toggle({ name: 'Sound', get: () => tune.sound, set: v => ((tune.sound = v), wakeSound()), quiet: 1 }),
      buttons([['Hide the buttons', () => bare(true), 'close']])
    );
  const FALL = [
    [0, 0, -1],
    [-1, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [0, -1, 0]
  ];
  const bare = on => {
    document.body.classList.toggle('bare', on);
    if (!on) return;
    show(null);
    toast(touchy ? 'Tap with three fingers to bring the buttons back.' : 'Press H to bring the buttons back.');
  };
  // The panel of the selected thing holds everything that can be done with it.
  const objectPanel = body => {
    if (sel.what == 'portal') return portalPanel(body);
    const turnIt = ['Rotate', () => (turning = !turning), 'spin', { on: () => turning }],
      copy = ['Copy', () => cloneBody(sel), 'copy'],
      bin = ['Delete', () => erase(sel), 'bin'];
    if (sel.what == 'wheel') {
      const H = sel.H;
      return body.append(
        buttons([['Push', () => (mark('', 'the push'), (H.w += 6)), 'kick'], turnIt, copy, bin]),
        row({ name: 'Size', min: 0.3, max: 2.5, def: 0.76, step: 0.02, get: () => H.R, set: v => (H.R = v) })
      );
    }
    if (sel.what == 'jet') {
      const E = sel.E;
      return body.append(
        buttons([turnIt, copy, bin]),
        chips(
          'what the fountain pours',
          Object.keys(THINGS)
            .filter(k => !THINGS[k].place)
            .map(k => [THINGS[k].name, k]),
          () => E.kind,
          v => (E.kind = v)
        ),
        row({ name: 'Speed', min: 0, max: 25, step: 0.5, def: 6, get: () => E.speed, set: v => (E.speed = v) }),
        row({
          name: 'Toys per second',
          min: 0.3,
          max: 20,
          log: 1,
          def: 1 / 0.35,
          get: () => 1 / E.every,
          set: v => ((E.every = 1 / v), (E.n = null))
        })
      );
    }
    const b = sel.b;
    body.append(
      buttons([
        ['Follow', () => ride(b), 'eye'],
        ['Freeze', () => freeze(b), 'pin', { on: () => b.pin }],
        ...(b.part && !b.soft ? [turnIt] : []),
        copy,
        bin
      ]),
      row({
        name: 'Size',
        min: 0.3,
        max: 4,
        def: 1,
        log: 1,
        get: () => W.sizeOf(b),
        set: v => (W.resize(b, Math.max(0.2, Math.min(6, v)) / W.sizeOf(b)), touch(b))
      }),
      row({
        name: 'Weight',
        min: 0.05,
        max: 100,
        log: 1,
        def: 1,
        get: () => b.w,
        set: v => (W.weigh(b, Math.max(0.01, v)), touch(b))
      })
    );
  };
  const angles = Q => {
    const t = Math.acos(Math.max(-1, Math.min(1, Q[8]))),
      level = Math.sin(t) < 1e-3;
    return { t, h: level ? Math.atan2(Q[3], Q[0]) : Math.atan2(Q[5], Q[2]), r: level ? 0 : Math.atan2(Q[7], -Q[6]) };
  };
  const SPINS = ['wheel', 'tumble', 'turn'];
  let axis = 'wheel';
  const portalPanel = body => {
    const k = sel.k,
      g = () => W.mouths[k],
      m = () => g().motion,
      deg = 180 / Math.PI;
    axis = SPINS.find(n => m()[n]) || axis;
    // Replaces the motion and keeps the spin.
    const change = o => {
      const spin = Object.fromEntries(SPINS.map(n => [n, m()[n]]));
      halt(k);
      Object.assign(m(), spin, o);
      show('object');
    };
    // The motions by name. Any other name is a path in PATHS.
    const KIND = {
      '': {},
      up: { dir: [0, 0, 1], amp: 0.8, slide: 2 },
      side: { dir: [1, 0, 0], amp: 0.8, slide: 2 },
      deep: { dir: [0, 1, 0], amp: 0.8, slide: 2 },
      orbit: { orbit: 1 }
    };
    const kind = () =>
      m().prog || (m().orbit ? 'orbit' : m().amp && m().slide ? ['side', 'deep', 'up'][m().dir.findIndex(v => v)] : '');
    body.append(
      buttons([
        ['Go through', () => (select(null), goThrough(k)), 'kick'],
        [
          'Turn over',
          () => (
            mark('', 'turning over the ' + NAME[k]),
            turnPortal(k, turn(unit([g().goal.Q[0], g().goal.Q[3], g().goal.Q[6]]), Math.PI))
          ),
          'flip'
        ],
        ['Rotate', () => (turning = !turning), 'spin', { on: () => turning }]
      ]),
      head('Motion'),
      chips(
        'the motion',
        [
          ['Still', ''],
          ['Up and down', 'up'],
          ['Sideways', 'side'],
          ['Forward and back', 'deep'],
          ['Around the room', 'orbit'],
          ['Drop', 'drop'],
          ['Sudden stop', 'stop'],
          ['Swing', 'arm'],
          ['Shake', 'shake']
        ],
        kind,
        n => change(KIND[n] || { prog: n })
      )
    );
    if (m().prog)
      body.append(
        row({
          name: 'Speed',
          min: 0.1,
          max: 3,
          log: 1,
          def: 1,
          unit: '×',
          get: () => m().pace ?? 1,
          set: v => (m().pace = v)
        })
      );
    else if (m().orbit)
      body.append(
        row({
          name: 'Turns per second',
          min: -0.6,
          max: 0.6,
          step: 0.01,
          get: () => m().orbit / TAU,
          set: v => (m().orbit = v * TAU || 1e-4)
        })
      );
    else if (kind())
      body.append(
        row({
          name: 'Distance',
          min: 0.05,
          max: 3,
          step: 0.05,
          get: () => m().amp,
          set: v => (m().amp = Math.max(0.01, v))
        }),
        row({
          name: 'Repeats per second',
          min: 0.02,
          max: 2,
          step: 0.02,
          get: () => m().slide / TAU,
          set: v => (m().slide = Math.max(0.01, v) * TAU)
        })
      );
    body.append(
      head('Spin'),
      chips(
        'the spin',
        [
          ['None', ''],
          ['Like a wheel', 'wheel'],
          ['Head over heels', 'tumble'],
          ['Like a door', 'turn']
        ],
        () => (m()[axis] ? axis : ''),
        n => {
          const v = m()[axis] || Math.PI;
          for (const q of SPINS) m()[q] = 0;
          if (n) m()[(axis = n)] = v;
        }
      ),
      row({
        name: 'Turns per second',
        min: -3,
        max: 3,
        step: 0.02,
        def: 0,
        get: () => m()[axis] / TAU,
        set: v => (m()[axis] = v * TAU)
      })
    );
    const turnTo = f => v => {
        const a = angles(g().goal.Q);
        f(a, v / deg);
        g().goal.Q = mul(mul(turn([0, 0, 1], a.h), turn([0, 1, 0], a.t)), turn([0, 0, 1], a.r));
        if (W.wires) W.unstring();
      },
      d = el('details', { open: exact }, el('summary', {}, 'Exact numbers'));
    d.ontoggle = () => (exact = d.open);
    d.append(
      ...[0, 1, 2].map(i =>
        row({
          name: ['X, left and right', 'Y, depth', 'Z, height'][i],
          min: -W.ROOM[i] + flat,
          max: W.ROOM[i] - flat,
          step: 0.05,
          get: () => g().goal.c[i],
          set: v =>
            shiftPortal(
              k,
              g().goal.c.map((q, j) => (j == i ? v : q))
            )
        })
      ),
      row({
        name: 'Tilt',
        min: 0,
        max: 180,
        step: 1,
        unit: '°',
        get: () => angles(g().goal.Q).t * deg,
        set: turnTo((a, v) => (a.t = v))
      }),
      row({
        name: 'Direction',
        min: -180,
        max: 180,
        step: 1,
        unit: '°',
        get: () => angles(g().goal.Q).h * deg,
        set: turnTo((a, v) => (a.h = v))
      })
    );
    body.append(d);
  };
  const helpPanel = body => {
    const box = el('div', { className: 'keys' });
    for (const [k, t] of [
      ['Click', 'throw a toy at the pointer'],
      ['Double-click', 'open the settings of a thing'],
      ['Drag', 'move a thing, or turn the view'],
      ['Right-click', 'put something at the pointer'],
      ['Right-drag', 'shift the view, as with Shift and drag'],
      ['Wheel', 'zoom, or move a dragged thing nearer or farther'],
      ['F', 'center the view on the selected thing'],
      ['Home', 'show the whole room'],
      ['Space', 'pause or play'],
      ['. ,', 'go one step forward or back'],
      ['[ ]', 'slow down or speed up time'],
      ['1 to ' + Object.keys(THINGS).length, 'choose a toy'],
      ['Ctrl', 'rotate in steps of 15°'],
      ['Ctrl+D', 'copy the selected thing'],
      ['Delete', 'delete the selected thing'],
      ['Ctrl+Z', 'undo the last change'],
      ['G', 'show or hide the gravity arrows'],
      ['H', 'hide or show the buttons']
    ])
      box.append(el('kbd', {}, k), el('span', {}, t));
    body.append(box);
  };
  // Time: shown while it is paused.
  let stripped = null;
  const strip = () => {
    const S = $('strip'),
      on = time.paused && !(panel && !wide.matches);
    document.body.classList.toggle('paused', on);
    if (on == stripped) return;
    stripped = on;
    S.hidden = !on;
    layout();
    if (!on) return;
    const keep = live;
    live = [];
    const back = row({
      name: 'Rewind',
      min: -Math.max(1, time.past.length - 1) / 10, // as far as the past is recorded
      max: 0,
      step: 0.1,
      unit: ' s',
      zero: 'now',
      get: () => (time.at < 0 ? 0 : (time.at - time.past.length + 1) / 10),
      set: v => rewind(time.past.length - 1 + Math.round(v * 10)),
      quiet: 1
    });
    S.replaceChildren(back);
    for (const f of live) f.keep = true;
    live = [...keep.filter(f => !f.strip), ...live.map(f => Object.assign(f, { strip: true }))];
  };
  const PANELS = {
    toys: ['Toys', toysPanel],
    portals: ['Portals', portalsPanel],
    room: ['Room', roomPanel],
    view: ['View', viewPanel],
    help: ['Mouse and keys', helpPanel],
    object: ['', objectPanel]
  };
  // The settings open on the tab used last.
  const TABS = ['toys', 'portals', 'room', 'view'],
    inSettings = () => TABS.includes(panel) && (wide.matches || panel != 'toys');
  let tab = wide.matches ? 'toys' : 'portals';
  $('tabs').append(
    ...TABS.map(t => el('button', { type: 'button', role: 'tab', onclick: () => show(t) }, PANELS[t][0]))
  );
  const show = p => {
    if (TABS.includes(p) && (wide.matches || p != 'toys')) tab = p;
    const P = $('panel'),
      again = p && p == panel,
      top = again ? $('pbody').scrollTop : 0;
    if (panel == 'object' && p != 'object' && sel && p) sel = null;
    panel = p;
    live = live.filter(f => f.keep);
    P.hidden = !p;
    $('pbody').replaceChildren();
    if (p) {
      let [title, fill] = PANELS[p];
      const d = $('phead').firstElementChild;
      d.style.display = 'none';
      if (p == 'object') {
        title = nameOf(sel).slice(4);
        title = title[0].toUpperCase() + title.slice(1);
        if (sel.what == 'portal') {
          d.style.display = '';
          d.style.background = ['var(--orange)', 'var(--blue)'][sel.k];
        }
      }
      $('phead').children[1].textContent = title;
      $('phead').children[1].hidden = TABS.includes(p);
      $('tabs').hidden = !TABS.includes(p);
      TABS.forEach((t, i) => $('tabs').children[i].setAttribute('aria-selected', t == p));
      fill($('pbody'));
      $('pbody').scrollTop = top;
    }
    P.classList.toggle('fold', p == 'object' && fold && !wide.matches);
    $('pfold').hidden = p != 'object' || wide.matches;
    $('pfold').setAttribute('aria-expanded', !fold);
    layout();
    refresh();
    if (p == 'object') bring();
  };
  // Parts of the screen covered by the panel. The picture moves only for a tall panel on a phone.
  const cover = { left: 0, right: 0 };
  const layout = () => {
    const P = $('panel'),
      r = P.getBoundingClientRect(),
      [w, h] = view.size(),
      side = wide.matches || h < 500,
      tall = !P.hidden && !side && panel != 'object';
    view.inset.right = !P.hidden && side && !wide.matches ? w - r.x : 0;
    view.inset.bottom = tall ? h - r.y - 40 : 0;
    cover.left = wide.matches ? 90 : 0;
    cover.right = !P.hidden && wide.matches ? w - r.x : 0;
    if (panel != 'object') view.inset.up = view.inset.side = 0;
  };
  $('pfold').append(icon('unfold'));
  $('pfold').onclick = $('phead').children[1].onclick = () => {
    if (panel != 'object' || wide.matches) return;
    fold = !fold;
    show('object');
  };
  $('halt').onclick = () => {
    mark('', 'stopping the ' + NAME[sel.k]);
    halt(sel.k);
    show('object');
  };
  $('pclose').append(icon('close'));
  $('pclose').onclick = () => (panel == 'object' ? select(null) : show(null));
  for (const [id, i, word] of [
    ['toys', 'add', 'Toys'],
    ['again', 'again', 'Restart'],
    ['arrows', 'arrows', 'Arrows'],
    ['tinker', 'tinker', 'Settings']
  ])
    $(id).append(icon(i), el('span', {}, word));
  const planePanel = () => ($('plan').hidden = !$('plan').hidden);
  for (const id of ['toys', 'help']) $(id).onclick = () => (plane && id == 'toys' ? planePanel() : show(panel == id ? null : id));
  $('tinker').onclick = () => (plane ? planePanel() : show(inSettings() ? null : tab));
  // The arrows of gravity. The choice holds for all scenes.
  const setArrows = on => {
    view.arrows = +on;
    write('arrows', +on);
    dress();
  };
  $('arrows').onclick = () => setArrows(!view.arrows);
  $('again').onclick = again;
  $('play').onclick = () => setPaused(!time.paused);
  $('scenes').append(icon('menu'), el('span', {}));
  $('undo').append(icon('undo'));
  $('redo').append(icon('redo'));
  $('help').append(icon('help'));
  // Browsers can swallow the click of a tap following another touch closely. The buttons of the bar therefore act when the
  // finger is lifted.
  let tapped = 0;
  $('bar').addEventListener('pointerup', e => {
    const b = e.target.closest?.('button');
    if (e.pointerType == 'mouse' || !b || b != document.elementFromPoint(e.clientX, e.clientY)?.closest('button'))
      return;
    tapped = performance.now();
    b.onclick();
  });
  $('bar').addEventListener('click', e => performance.now() - tapped < 500 && e.stopPropagation(), true);
  // Shows the state of the buttons.
  let dressed = '';
  const dress = () => {
    const slow = time.rate != 1,
      key = [
        time.paused,
        time.rate.toFixed(2),
        tune.kind,
        panel,
        view.arrows,
        undos.length > 0,
        redos.length > 0
      ].join();
    if (key == dressed) return;
    dressed = key;
    $('play').replaceChildren(
      icon(time.paused ? 'play' : 'pause'),
      el('span', {}, (time.paused ? 'Play' : 'Pause') + (slow ? ' ' + NUM(time.rate) + '×' : ''))
    );
    // the button shows the toy in hand
    $('toys').replaceChildren(icon(tune.kind), el('span', {}, 'Toys'));
    for (const n of ['toys', 'help']) $(n).setAttribute('aria-pressed', panel == n);
    $('tinker').setAttribute('aria-pressed', inSettings());
    $('arrows').setAttribute('aria-pressed', !!view.arrows);
    $('undo').hidden = !undos.length;
    $('redo').hidden = !redos.length;
    strip();
  };
  // Sound: every knock plays a note of a scale, lower for bigger things.
  let ear = null,
    lastNote = 0;
  const wakeSound = () => {
    if (!tune.sound) return;
    try {
      ear ||= new (window.AudioContext || window.webkitAudioContext)();
      ear.resume();
    } catch {}
  };
  W.onhit = (v, r) => {
    if (!tune.sound || !ear || ear.state != 'running' || ear.currentTime - lastNote < 0.02) return;
    lastNote = ear.currentTime;
    const scale = [0, 2, 4, 7, 9],
      n = Math.round(12 * Math.log2(0.13 / r) + 2 * v),
      s = scale[((n % 5) + 5) % 5] + 12 * Math.max(-2, Math.min(2, Math.floor(n / 8))),
      o = ear.createOscillator(),
      g = ear.createGain();
    o.type = 'triangle';
    o.frequency.value = 330 * 2 ** (s / 12);
    g.gain.setValueAtTime(Math.min(0.22, 0.03 * v), ear.currentTime);
    g.gain.exponentialRampToValueAtTime(1e-4, ear.currentTime + 0.5);
    o.connect(g).connect(ear.destination);
    o.start();
    o.stop(ear.currentTime + 0.5);
  };
  // Tilting the phone.
  const onTilt = e => {
    if (e.beta == null) return;
    const b = (e.beta * Math.PI) / 180,
      c = (e.gamma * Math.PI) / 180,
      m = no(W.G) || 3,
      x = Math.cos(b) * Math.sin(c),
      y = -Math.sin(b),
      z = -Math.cos(b) * Math.cos(c);
    // axes of the screen: right, up, towards the user
    down = unit(add(add(sc(cam.R, x), cam.U, y), cam.f, -z));
    W.G = sc(down, m);
  };
  const setTilt = async on => {
    tune.tilt = on;
    removeEventListener('deviceorientation', onTilt);
    if (!on) return;
    try {
      const D = window.DeviceOrientationEvent;
      if (D && D.requestPermission && (await D.requestPermission()) != 'granted') throw 0;
      addEventListener('deviceorientation', onTilt);
      let ok = false;
      addEventListener('deviceorientation', e => (ok ||= e.beta != null), { once: true });
      setTimeout(() => {
        if (ok || !tune.tilt) return;
        tune.tilt = false;
        toast('This browser does not tell the page how the phone is tilted.');
        refresh();
      }, 900);
    } catch {
      tune.tilt = false;
      toast('This browser does not tell the page how the phone is tilted.');
      refresh();
    }
  };
  let store = {};
  const read = (k, d) => {
      try {
        return JSON.parse(localStorage.getItem('portals.' + k)) ?? d;
      } catch {
        return store[k] ?? d;
      }
    },
    write = (k, v) => {
      store[k] = v;
      try {
        localStorage.setItem('portals.' + k, JSON.stringify(v));
        return true;
      } catch {
        return false;
      }
    };
  view.arrows = read('arrows', 1);
  tune.speed = read('force', TUNE.speed);
  const seen = read('seen', 0);
  view.onpass = () => buzz(12);
  // Saving.
  const thumb = () => {
    try {
      view.render(0);
      const c = el('canvas', { width: 240, height: 180 }),
        s = Math.min(cv.width / 4, cv.height / 3);
      c.getContext('2d').drawImage(cv, (cv.width - 4 * s) / 2, (cv.height - 3 * s) / 2, 4 * s, 3 * s, 0, 0, 240, 180);
      return c.toDataURL('image/jpeg', 0.7);
    } catch {
      return '';
    }
  };
  const trim = v =>
    typeof v == 'number'
      ? +v.toPrecision(7)
      : Array.isArray(v)
        ? v.map(trim)
        : v && typeof v == 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, trim(q)]))
          : v;
  const eye = () => trim({ at: cam.at, R: cam.R, U: cam.U, f: cam.f, dist: cam.dist });
  const keep = () => {
    const mine = read('mine', []),
      n = 1 + Math.max(0, ...mine.map(m => +(/^My room (\d+)$/.exec(m.name) || [0, 0])[1]));
    mine.unshift({
      id: 'm' + Date.now().toString(36),
      name: 'My room ' + n,
      say: '',
      img: thumb(),
      eye: eye(),
      lens: view.lens,
      data: trim(W.save())
    });
    const ok = write('mine', mine.slice(0, 40));
    toast(ok ? 'Saved as “My room ' + n + '”.' : 'This browser does not allow saving. Your room stays in the list until you close the page.');
  };
  const pack = async () => {
    const s = JSON.stringify({ eye: eye(), lens: view.lens, data: trim(W.save()) });
    try {
      const z = new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw')));
      const b = new Uint8Array(await z.arrayBuffer());
      let t = '';
      for (const c of b) t += String.fromCharCode(c);
      return 'portal:' + btoa(t);
    } catch {
      return s;
    }
  };
  const unpack = async t => {
    t = t.trim();
    let s = t;
    if (t.startsWith('portal:')) {
      const b = Uint8Array.from(atob(t.slice(7)), c => c.charCodeAt(0));
      s = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    const o = JSON.parse(s);
    if (!o.data || !o.data.mouths) throw 0;
    return { id: 'text', name: 'Opened room', say: '', ...o };
  };
  // The list of scenes.
  const library = () => {
    const L = $('list'),
      mine = read('mine', []),
      last = read('last', null);
    L.replaceChildren();
    const card = (s, img, del) => {
      const b = el(
          'button',
          { type: 'button', onclick: () => (openLib(false), go(s)) },
          img ? el('img', { alt: '', src: img }) : el('em'),
          el('b', {}, s.name),
          el('span', {}, said(s))
        ),
        c = el('div', { className: 'card' }, b);
      if (s === scene || s.id == scene.id) c.setAttribute('aria-current', 'true');
      if (del)
        c.append(
          el(
            'button',
            { type: 'button', className: 'ico del', 'aria-label': 'Delete ' + s.name, onclick: del },
            icon('bin')
          )
        );
      return c;
    };
    const group = (title, cards) =>
      cards.length && L.append(el('h2', {}, title), el('div', { className: 'cards' }, ...cards));
    // sharing
    const box = el('textarea', { placeholder: 'Paste a copied room here to open it', 'aria-label': 'Room as text' }),
      share = el(
        'details',
        {},
        el('summary', {}, 'Share a room as text'),
        buttons([
          [
            'Copy this room',
            async () => {
              box.value = await pack();
              try {
                await navigator.clipboard.writeText(box.value);
                toast('Copied. Anyone can open the room by pasting the text here.');
              } catch {
                box.focus();
                box.select();
                toast('The browser could not copy the text. Please copy it yourself.');
              }
            },
            'copy'
          ]
        ]),
        box
      );
    box.onpaste = () =>
      setTimeout(async () => {
        try {
          const s = await unpack(box.value);
          openLib(false);
          go(s);
        } catch {
          toast('This text does not contain a room.');
        }
      });
    if (plane) {
      L.append(buttons([['Theory', () => openTheory(true), 'text']]));
      const C = paper.scenes.map(s => {
        const c = el(
          'div',
          { className: 'card' },
          el(
            'button',
            { type: 'button', onclick: () => (openLib(false), goPlane(s.id)) },
            THUMBS['plane-' + s.id] ? el('img', { alt: '', src: THUMBS['plane-' + s.id] }) : el('em'),
            el('b', {}, s.name),
            el('span', {}, s.say)
          )
        );
        if (s == paper.scene) c.setAttribute('aria-current', 'true');
        return c;
      });
      return group('Portals in the plane', C);
    }
    L.append(
      buttons([
        ['Empty room', () => (openLib(false), go(LIB.find(s => s.id == 'empty'))), 'ring'],
        ['Save this room', () => (keep(), library()), 'add'],
        ['Theory', () => openTheory(true), 'text']
      ])
    );
    group('Your rooms', [
      ...(last ? [card({ ...last, id: 'last', name: 'Where you left off' }, last.img)] : []),
      ...mine.map(m =>
        card(m, m.img, () => {
          write(
            'mine',
            read('mine', []).filter(q => q.id != m.id)
          );
          library();
        })
      )
    ]);
    for (const g of new Set(LIB.map(s => s.group)))
      group(
        g,
        LIB.filter(s => s.group == g).map(s => card(s, THUMBS[s.id]))
      );
    L.append(
      el(
        'details',
        {},
        el('summary', {}, 'The physics in short'),
        ...[
          'The two rings are the same ring in two places. Whatever goes into one portal comes out of the other, and its speed relative to the ring stays the same.',
          'You decide how the portals move. Drag a portal by its ring, or choose a motion in its settings.',
          'The arrows show which way things fall at each place. Red means a strong pull, and a dot means none.',
          'Far from the portals, gravity is the normal gravity of the room. The two portals are the same place, so gravity has to be the same at both. This is why it changes its strength and direction near them.',
          'A portal that speeds up or brakes also pulls on the things around it. You can see this in the scene “Stopped halfway”. The pull acts everywhere without delay, as gravity does in Newton’s physics.',
          'The shape of the opening makes no difference. Things move the same way through a flat opening and through a half-sphere with the same ring.',
          'While the portals are at rest, they do not change the energy of a ball. Moving portals can add energy or take it away, and so can your hand.'
        ].map(t => el('p', { className: 'note got' }, t)),
        el(
          'button',
          { type: 'button', className: 'go', onclick: () => openTheory(true) },
          icon('text'),
          'Read the theory'
        )
      ),
      el(
        'details',
        {},
        el('summary', {}, 'The sheet and complex numbers'),
        ...[
          'Imagine a flat slice of the room that cuts through both portals. We bend it like paper until the portals touch and glue it together there. The space between the portals becomes a tube, and the sheet is crumpled only at the edges of the portals. The idea comes from Optozorax.',
          'If you walk around the edge of a portal, you are at the other portal after 360°, and back at your starting point after 720°.',
          'We can write every place on the slice as a complex number z = x + iy. Let e be an edge of a portal, a point where the slice cuts through its ring. A square root halves angles, so while you walk 720° around e, the number √(z − e) makes one ordinary turn of 360°. If we draw √(z − e) instead of z, the crumpled place becomes flat.',
          'If one portal spins like a coin, only the part of the slice around this portal turns with it. After one full turn the slice looks the same as before, but the sheet has become its mirror image. The sheet needs two turns to look the same as before. A belt behaves in a similar way: you can undo two full twists without turning its ends, but you can’t undo a single one.',
          'We compute the sheet as a net of springs that try to keep all lengths as they are in the room. On average the lengths are off by 2 to 4%, and near the portals by much more.',
          'In three dimensions we use the whole ring instead of the point e. Take a ring with the centre c and the radius r, and let n be the vector of length 1 that points along its axis. We calculate with the complex centre p = c + i·r·n and give every place q the number Z = (q − p)², the scalar product of q − p with itself.',
          'The phase of Z is the angle that you have walked around the ring. The real part of √Z works like a distance to the portal: it is positive in front of the portal and negative after you have gone through. The page uses √Z to compute gravity and the motion of space.'
        ].map(t => el('p', { className: 'note got' }, t)),
        el(
          'button',
          { type: 'button', className: 'go', onclick: () => openSheet(true) },
          icon('sheet'),
          'Open the sheet'
        )
      ),
      share,
      el('details', {}, el('summary', {}, 'Source code'), el('a', { className: 'go', href: SOURCE, target: '_blank', rel: 'noopener' }, 'github.com/CRG2K/moving-portals'))
    );
  };
  // The sheet covers the room, and the room waits meanwhile.
  const sheet = Sheet($('sheet'), SHEET, icon),
    openSheet = (on, id) => {
      if (on) {
        openLib(false);
        show(null);
        toast('');
      }
      sheet.show(on, id);
      if (!on) cv.focus({ preventScroll: true });
    };
  // The theory covers everything else. Its buttons lead to scenes.
  const theory = $('theory'),
    openTheory = on => {
      theory.hidden = !on;
      if (on) {
        toast('');
        theory.scrollTop = 0;
      } else if ($('lib').hidden) cv.focus({ preventScroll: true });
    };
  theory.querySelector('.out').append(icon('close'));
  theory.querySelector('.out').onclick = () => openTheory(false);
  for (const b of theory.querySelectorAll('[data-scene]'))
    b.onclick = () => {
      openTheory(false);
      openLib(false);
      dims(false);
      go(LIB.find(s => s.id == b.dataset.scene));
    };
  // The switch between the plane and the room. The plane is a world of its own with its own scenes (flatland.js).
  const paper = Flatland($('flat'), Plane);
  let plane = false,
    owed = 0,
    point = null; // the mouse over the plane
  const planeTitle = () => {
    $('scenes').querySelector('span').textContent = paper.scene.name;
    $('say').textContent = paper.scene.say;
    $('say').style.opacity = 1;
  };
  const dims = on => {
    plane = on;
    document.body.classList.toggle('plane', on);
    show(null);
    select(null);
    $('flat').hidden = !on;
    [...$('dims').children].forEach((b, i) => b.setAttribute('aria-pressed', !i == on));
    $('hint').textContent = on
      ? (touchy ? 'Tap' : 'Click') + ' to drop a thing. Drag things and portals to move them.' + (touchy ? '' : ' Turn a portal with the wheel.') + ' The brighter, the stronger the pull.'
      : (touchy ? 'Tap' : 'Click') + ' a place to throw a ball there. Drag a ring to move its portal. Drag empty space to turn the view.';
    $('plan').hidden = !(on && matchMedia('(min-width:1050px) and (min-height:561px) and (min-aspect-ratio:3/2)').matches); // there is room for the settings next to the plane
    if (on) planeTitle();
    else entitle(scene);
    dress();
  };
  const goPlane = id => {
    paper.load(id);
    planeTitle();
    setPaused(false);
  };
  paper.onhit = (v, r) => W.onhit(v, r);
  {
    const f = $('flat');
    let id = null,
      from = null;
    f.onpointerdown = e => {
      e.preventDefault();
      wakeSound();
      $('hint').classList.remove('on');
      if (id != null || e.button) return;
      id = e.pointerId;
      f.setPointerCapture(id);
      from = { X: e.clientX, Y: e.clientY, took: paper.down(e.clientX, e.clientY, e.pointerType != 'mouse') };
    };
    f.onpointermove = e => {
      point = e.pointerType == 'mouse' ? [e.clientX, e.clientY] : null;
      if (e.pointerId == id) {
        if (Math.hypot(e.clientX - from.X, e.clientY - from.Y) > 5) from.far = true;
        paper.move(e.clientX, e.clientY, time.paused);
      } else f.style.cursor = paper.over(e.clientX, e.clientY) ? 'grab' : 'crosshair';
    };
    f.onpointerup = f.onpointercancel = e => {
      if (e.pointerId != id) return;
      id = null;
      paper.up();
      if (e.type == 'pointerup' && !from.took && !from.far) paper.drop(tune.kind, e.clientX, e.clientY);
    };
    f.onpointerleave = () => (point = null);
    f.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        const k = paper.portalAt(e.clientX, e.clientY);
        if (k != null && !paper.turn(k, (Math.sign(e.deltaY) * Math.PI) / 36)) toast('Something is in the opening.');
      },
      { passive: false }
    );
    // the settings of the plane
    const slider = (name, lo, hi, step, get, set, say) => {
      const out = el('b', {}),
        i = el('input', { type: 'range', min: lo, max: hi, step, 'aria-label': name });
      const f = () => {
        i.value = get();
        out.textContent = say(get());
      };
      i.oninput = () => (set(+i.value), f());
      live.push(f);
      f.keep = true;
      return el('label', {}, el('span', {}, name), out, i);
    };
    $('plan').append(
      el(
        'div',
        { className: 'things' },
        ...['ball', 'cube', 'domino'].map(k => {
          const b = el('button', { type: 'button', onclick: () => ((tune.kind = k), dress()) }, icon(k), THINGS[k].name),
            f = () => b.setAttribute('aria-pressed', tune.kind == k);
          f.keep = true;
          live.push(f);
          return b;
        })
      ),
      slider('Opening', -1, 1, 0.05, () => paper.h, paper.wide, v => (Math.abs(v) < 0.01 ? 'straight' : Math.abs(v) > 0.99 ? 'half circle' : 'bulging')),
      slider('Gravity', 0, 20, 0.2, () => -paper.G[1], v => ((paper.G = [0, -v]), paper.refresh()), v => v.toFixed(1)),
      slider('Speed of time', 0.1, 2, 0.05, () => time.rate, v => (time.rate = v), v => v.toFixed(2) + '×'),
      el('p', { className: 'note' }, 'The darts and the glow show how a body at rest accelerates. The brighter it is, the stronger the pull. Black means no pull.')
    );
  }
  [...$('dims').children].forEach((b, i) => {
    b.onclick = () => dims(!i);
    b.setAttribute('aria-pressed', !!i);
  });
  $('sheets').append(icon('sheet'), 'Sheet');
  $('sheets').onclick = () => openSheet(true);
  $('sheet').querySelector('.out').append(icon('close'));
  $('sheet').querySelector('.out').onclick = () => openSheet(false);
  const openLib = on => {
    if (on) {
      library();
      toast('');
    }
    $('lib').hidden = !on;
    if (!on) return cv.focus({ preventScroll: true });
    $('lib').scrollTop = 0;
  };
  $('scenes').onclick = () => openLib(true);
  $('close').append(icon('close'));
  $('close').onclick = () => openLib(false);
  // Keyboard.
  const typing = e => e.target.tagName == 'TEXTAREA' || (e.target.tagName == 'INPUT' && e.target.type == 'text');
  addEventListener('keydown', e => {
    if (e.key == 'Control' || e.key == 'Shift' || e.key == 'Alt') keys.add(e.key);
    if (typing(e)) return;
    const c = e.code,
      ctrl = e.ctrlKey || e.metaKey;
    if (!theory.hidden) return c == 'Escape' && openTheory(false);
    if (sheet.on) {
      if (c == 'Escape') openSheet(false);
      else if (c == 'Space' && e.target.tagName != 'BUTTON') sheet.play();
      return;
    }
    if (c == 'Escape') {
      if (closeMenu()) return;
      if (!$('lib').hidden) return openLib(false);
      if (document.body.classList.contains('bare')) return bare(false);
      if (cam.ride) return land();
      if (sel) return select(null);
      return show(null);
    }
    if (!$('lib').hidden) return;
    if (ctrl) {
      if (c == 'KeyZ') e.shiftKey ? $('redo').click() : $('undo').click();
      else if (c == 'KeyY') $('redo').click();
      else if (c == 'KeyD' && sel && sel.what != 'portal') cloneBody(sel);
      else if (c == 'KeyS') keep();
      else return;
      e.preventDefault();
      return;
    }
    if (e.repeat && c != 'Period' && c != 'Comma') return e.preventDefault();
    const names = Object.keys(THINGS);
    if (/^Digit[1-9]$/.test(c) && names[+c[5] - 1]) hold(names[+c[5] - 1]);
    else if (c == 'Space') setPaused(!time.paused);
    else if (c == 'Period') oneStep();
    else if (c == 'Comma') rewind((time.at < 0 ? time.past.length : time.at) - 1);
    else if (c == 'BracketLeft' || c == 'BracketRight') {
      time.rate = Math.max(1 / 32, Math.min(4, time.rate * (c == 'BracketLeft' ? 0.5 : 2)));
      refresh();
    } else if (c == 'Delete' || c == 'Backspace') {
      if (sel?.what != 'portal') erase(sel);
    } else if (c == 'KeyF') focus(sel);
    else if (c == 'Home') glideHome();
    else if (c == 'KeyG') setArrows(!view.arrows);
    else if (c == 'KeyH') bare(!document.body.classList.contains('bare'));
    else if (/^Arrow/.test(c)) {
      stay();
      view.turn(
        c == 'ArrowLeft' ? 0.12 : c == 'ArrowRight' ? -0.12 : 0,
        c == 'ArrowUp' ? 0.1 : c == 'ArrowDown' ? -0.1 : 0
      );
    } else return;
    e.preventDefault();
  });
  addEventListener('keyup', e => {
    keys.delete(e.key);
  });
  addEventListener('blur', () => keys.clear());
  addEventListener('resize', layout);
  addEventListener(
    'touchstart',
    e => e.touches.length >= 3 && document.body.classList.contains('bare') && bare(false),
    { passive: true }
  );
  W.onpass = (b, k) => {
    if (b.thrown && !b.felt) {
      b.felt = 1;
      buzz(8);
    }
  };
  // Main loop.
  const picture2 = dt => {
    if (hover && hover.stale && !pts.size) {
      const h = view.pick(hover.X, hover.Y, 9);
      hover = { X: hover.X, Y: hover.Y, what: h.what, k: h.k, handle: !!grabHandle(hover.X, hover.Y, 11) };
      cv.style.cursor = hover.handle || keyOf(h) ? 'grab' : 'crosshair';
    }
    if (pts.size) cv.style.cursor = dragging() || active ? 'grabbing' : '';
    view.paused = time.paused;
    view.render(dt);
    drawHandles();
    const talk = !edited && !cam.ride && !panel;
    $('say').style.opacity = talk && scene.say ? 1 : 0;
    $('hint').classList.toggle('on', !cam.ride && !edited && now > 0.3 && now < 14 && !sel && !panel && !seen);
  };
  const alive = dt => {
    now += dt;
    if (sel && sel.b && (sel.b.gone || !W.balls.includes(sel.b))) select(null);
    if (cam.ride && (cam.ride.gone || !W.balls.includes(cam.ride))) land();
    glideOn(dt);
    // a dragged thing stays under the finger while the camera moves
    for (const p of pts.values()) if (p.job == 'drag') drag(p);
  };
  $('hint').replaceChildren(
    (touchy ? 'Tap' : 'Click') + ' a place to throw a ball there. ',
    el('br'),
    'Drag a ring to move its portal. ',
    el('br'),
    'Drag empty space to turn the view.'
  );
  let last = 0,
    slow = 16,
    good = 0,
    wait = 2500,
    tried = -1e9,
    beat = 0,
    kept = 0;
  const frame = t => {
    const raw = Math.min(250, t - last),
      dt = Math.max(0.001, Math.min(0.05, raw / 1000));
    last = t;
    if (sheet.on) sheet.frame(t);
    else if ($('lib').hidden && theory.hidden && plane) {
      if (!time.paused) {
        owed += Math.abs(raw - 1000 / 60) < 2.5 ? 1 : raw * 0.06;
        const t0 = performance.now();
        while (owed > 0.02) {
          paper.step(STEP * time.rate);
          owed -= 1;
          if (performance.now() - t0 > 20) owed = Math.min(0, owed);
        }
      }
      paper.arrows = !!view.arrows;
      paper.draw(point);
      if (t - beat > 200) {
        beat = t;
        for (const f of live) f();
      }
    } else if ($('lib').hidden && theory.hidden) {
      const t0 = performance.now();
      alive(dt);
      if (!time.paused) {
        // steps of fixed length, so that the result depends neither on the screen nor on the speed of the device
        const h = STEP * Math.min(1, time.rate),
          per = Math.max(1, time.rate);
        time.owed += (Math.abs(raw - 1000 / 60) < 2.5 ? 1 : raw * 0.06) * per;
        // A step in two parts is spread over two pictures if the screen is fast enough.
        for (let left = Math.ceil(per) + 2; left > 0 && time.owed > 0.02; left--) {
          const half = raw < 12 && W.parts(h) == 2;
          tick(half ? h / 2 : h, half ? 1 : undefined);
          time.owed -= half ? 0.5 : 1;
          if (performance.now() - t0 > 28) break;
        }
        // after a delay the missing time is left out
        time.owed = Math.min(0, time.owed);
        time.ahead = -time.owed * h;
      } else {
        time.ahead = 0;
        if (W.edit()) view.wake();
      }
      view.camera(dt);
      const cost = performance.now() - t0;
      // The state is up to one step ahead of the clock. The picture shows it at the exact time, so that motion is even at
      // any frame rate.
      W.back(cam.ride ? 0 : time.ahead, () => picture2(dt));
      if (t - beat > 200) {
        beat = t;
        for (const f of live) f();
        if (dirty && !pts.size && !busyRow) adopt();
      }
      if (edited && t - kept > 5000) {
        kept = t;
        write('last', { say: '', eye: eye(), lens: view.lens, data: trim(W.save()) });
        write('seen', 1);
      }
      // lower or raise the sharpness of the picture with the time left for drawing
      if (raw < 200) {
        slow = slow * 0.93 + Math.max(0, raw - cost * 0.7) * 0.07;
        const top = Math.max(1, 2 / (devicePixelRatio || 1));
        if (slow > 22 && view.scale > 0.4) {
          view.scale = Math.max(0.4, view.scale * 0.87);
          wait = t - tried < 3000 ? Math.min(60000, wait * 3) : 2500;
          slow = 16;
          good = 0;
        } else if (slow < 18) {
          good += raw;
          if (good > wait && view.scale < top) {
            view.scale = Math.min(top, view.scale * 1.15);
            tried = t;
            good = 0;
          }
        } else good = 0;
      }
    }
    if (!view.lost()) requestAnimationFrame(frame);
  };
  things($('shelf'));
  for (const f of live) f.keep = true;
  if (view.start()) {
    const run = () =>
      requestAnimationFrame(t => {
        last = t;
        frame(t);
      });
    cv.addEventListener('webglcontextlost', e => e.preventDefault());
    let losses = 0;
    cv.addEventListener('webglcontextrestored', () => {
      if (++losses > 2) {
        $('msg').textContent = 'The graphics of this browser stopped several times. Please reload the page or try another browser.';
        return;
      }
      view.start();
      run();
    });
    load(LIB.find(s => '#' + s.id == location.hash) || LIB[0]);
    // An address can end with a scene (#twist), #theory, #sheet or a scenario of the sheet (#sheet-spin).
    const follow = first => {
      const [, name, id] = /^#(\w+)-?(\w*)$/.exec(location.hash) || [],
        s = LIB.find(s => s.id == name);
      if (name == 'theory') openTheory(true);
      else if (name == 'sheet') openSheet(true, id);
      else if (paper.scenes.some(q => q.id == name)) {
        if (!plane) dims(true);
        goPlane(name);
      } else if (s) {
        dims(false);
        if (!first) go(s);
      }
    };
    paper.load('fast');
    dims(true);
    follow(true);
    addEventListener('hashchange', () => follow());
    dress();
    window.__z = {
      W,
      LIB,
      view,
      tune,
      time,
      load: id => load(LIB.find(s => s.id == id)),
      openLib,
      sheet,
      openSheet,
      paper,
      dims,
      show,
      select,
      run(T, h = 1 / 60) {
        for (let t = 0; t < T - 1e-9; t += h) {
          alive(h);
          if (!time.paused) {
            const n = Math.max(1, Math.round(time.rate));
            for (let i = 0; i < n; i++) tick(STEP * Math.min(1, time.rate));
          } else W.edit();
          view.camera(h);
          if (hover) hover.stale = true;
        }
        for (const f of live) f();
        if (dirty && !pts.size && !busyRow) adopt();
      },
      render: picture2,
      set scale(v) {
        view.scale = v;
      }
    };
    // builds the tables for curved surfaces while nothing else happens
    const todo = [];
    for (let i = 1; i <= 20; i++) todo.push((i * Math.PI) / 40, (-i * Math.PI) / 40);
    const more = d => {
      if ((d?.timeRemaining?.() ?? 5) > 4) {
        const c = todo.shift();
        W.fields[0].door(c);
        W.fields[1].door(c);
      }
      if (todo.length) (self.requestIdleCallback || (f => setTimeout(f, 90)))(more);
    };
    if (!window.__test) {
      more();
      run();
    }
  }
})();
