"""Uses the page the way a person does and looks for glitches.

    python3 check/watch.py [path/to/index.html] [scene or gesture ...] [--phone | --pc] [--out DIR] [--seconds S] [--sheets]

The page runs in headless Chrome with a clock that this script moves by 1/60 s per frame. Slow drawing therefore changes
nothing, and a run can be repeated exactly. Each case is a scene left alone or a scene with a gesture of the fingers or the
mouse. For every frame the script stores the state as it is drawn. The detectors go through these states and list everything
that a person would see as a glitch. The case then runs again and takes pictures around each finding, `--sheets` also takes
pictures of two quiet parts. DIR (default /tmp/watch/out) gets
    table.txt           all findings
    CASE.LAYOUT.jpg     a strip of consecutive frames for each finding, with the frame numbers
    CASE.LAYOUT.json    the findings with all numbers
Look at the pictures: a ball squeezed between two portals is really fast, and arrows next to a rim really turn quickly. The program
ends with an error only if the page reports one, a number is broken or a gesture cannot be done.
"""
import argparse
import base64
import contextlib
import io
import json
import math
import pathlib
import socket
import subprocess
import sys
import time

import cv2
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent.resolve()
OPTIONS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
DT = 1 / 60

CLOCK = r"""
(() => {
  // a clock of our own for frames, timers and performance.now, and random numbers with a fixed seed
  const F = (window.__clock = { t: 1000, raf: [], timers: [], id: 1, want: false, log: [], errors: [] });
  F.real = performance.now.bind(performance);
  performance.now = () => F.t;
  Date.now = () => 1.7e12 + F.t;
  window.requestAnimationFrame = f => (F.raf.push([F.id, f]), F.id++);
  window.cancelAnimationFrame = i => (F.raf = F.raf.filter(q => q[0] != i));
  window.setTimeout = (f, ms = 0, ...a) => (F.timers.push({ i: F.id, at: F.t + ms, f, a }), F.id++);
  window.setInterval = (f, ms = 1, ...a) => (F.timers.push({ i: F.id, at: F.t + ms, f, a, ms }), F.id++);
  window.clearTimeout = window.clearInterval = i => (F.timers = F.timers.filter(q => q.i != i));
  window.requestIdleCallback = () => 0;
  let s = 12345;
  Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  addEventListener('error', e => F.errors.push(String(e.message)));
  // frames without a picture leave out the work of the graphics card
  for (const f of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    const P = WebGL2RenderingContext.prototype,
      old = P[f];
    P[f] = function (...a) {
      if (F.want) old.apply(this, a);
    };
  }
  F.frame = () => {
    F.t += 1000 / 60;
    for (const q of F.timers.filter(q => q.at <= F.t)) {
      if (q.ms) q.at += q.ms;
      else F.timers = F.timers.filter(p => p !== q);
      if (typeof q.f == 'function') q.f(...q.a);
    }
    const L = F.raf;
    F.raf = [];
    for (const [, f] of L) f(F.t);
  };
  const r = v => Math.round(v * 1e5) / 1e5,
    R = L => Array.from(L, r);
  F.begin = () => {
    const { W, view } = __z,
      draw = view.render,
      cv = document.getElementById('c'),
      over = document.getElementById('g'),
      pic = document.createElement('canvas'),
      pen = pic.getContext('2d');
    F.n = 0;
    view.render = dt => {
      __z.scale = F.want ? F.sharp : 0.08;
      draw(dt);
      const body = b => [
        b.id, ...R(b.x), ...R(b.v), r(b.r), r(b.size ?? 1), b.part ? 1 : 0, b.gone ? 1 : 0, b.in ? 1 : 0, b.pin ? 1 : 0
      ];
      const pins = view.pins?.() ?? [];
      const s = {
        n: F.n,
        t: r(W.t),
        cut: W.cut,
        paused: +__z.time.paused,
        G: R(W.G),
        cam: [...R(view.cam.at), ...R(view.cam.f), r(view.cam.dist)],
        m: W.mouths.map((g, k) => [...R(g.c), ...R(g.Q), ...R(g.V), ...R(g.O), g.dragged ? 1 : 0, W.driven(k) ? 1 : 0]),
        b: W.balls.map(body),
        links: W.links.map(l => [l.a.id, l.b.id]),
        hands: [...W.hands.values()].map(h => h.b ? h.b.id : -1),
        pins: pins.map(p => [...R(p.x), ...R(p.s || [0, 0, 0])])
      };
      F.log.push(s);
      if (F.want) {
        const w = F.wide,
          h = Math.round((w * cv.clientHeight) / cv.clientWidth);
        pic.width = w;
        pic.height = h;
        pen.drawImage(cv, 0, 0, w, h);
        pen.drawImage(over, 0, 0, w, h);
        s.pic = pic.toDataURL('image/jpeg', 0.8);
      }
      F.n++;
    };
  };
  F.run = n => {
    for (let i = 0; i < n; i++) F.frame();
  };
  F.take = () => {
    const L = F.log;
    F.log = [];
    return JSON.stringify(L);
  };
})();
"""


@contextlib.contextmanager
def stage(index, phone):
    """Serves the folder of index.html and yields a Hand that uses the page."""
    index = pathlib.Path(index).resolve()
    with socket.socket() as s:
        s.bind(('', 0))
        port = s.getsockname()[1]
    server = subprocess.Popen(['python3', '-m', 'http.server', str(port), '--directory', str(index.parent)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.6)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='chrome', args=OPTIONS)
            size = {'width': 412, 'height': 860} if phone else {'width': 1200, 'height': 750}
            context = browser.new_context(viewport=size, device_scale_factor=1, has_touch=phone, is_mobile=phone)
            yield lambda: Hand(context, f'http://127.0.0.1:{port}/{index.name}', phone)
            browser.close()
    finally:
        server.kill()


class Hand:
    """Opens the page anew, moves its clock and touches it."""

    def __init__(self, context, url, phone):
        self.phone = phone
        self.tab = context.new_page()
        self.errors = []
        self.tab.on('pageerror', lambda e: self.errors.append(str(e)[:300]))
        self.tab.add_init_script(CLOCK)
        self.tab.goto(url)
        self.tab.wait_for_function('window.__z', timeout=30000, polling=100)
        self.tab.evaluate('__z.dims(false)')
        self.cdp = context.new_cdp_session(self.tab)
        self.windows = []  # frames to take pictures of
        self.n = 0
        self.frames = []
        self.notes = []
        self.js(f'__clock.sharp={0.6 if phone else 0.5};__clock.wide={206 if phone else 400};__clock.begin()')

    def js(self, code):
        return self.tab.evaluate(code)

    def close(self):
        self.tab.close()

    def run(self, n=1):
        """Lets n frames pass."""
        end = self.n + n
        while self.n < end:
            want = any(a <= self.n <= b for a, b in self.windows)
            stop = min([end] + [q for a, b in self.windows for q in (a, b + 1) if q > self.n])
            self.js(f'__clock.want={str(want).lower()};__clock.run({stop - self.n})')
            self.n = stop
        self.frames += json.loads(self.js('__clock.take()'))

    def scene(self, name):
        self.js("document.getElementById('lib').hidden=true")
        self.js(f"__z.load('{name}')")
        self.note('scene ' + name)

    def note(self, text):
        self.notes.append((self.n, text))

    def at(self, code):
        """Screen position of a point given as JavaScript."""
        return self.js(f'__z.view.toScreen({code}).slice(0,2)')

    def ring(self, k, angle=0.0):
        """A point of rim k. Without an angle, the one that is best to grab."""
        return self.at(f'(()=>{{const g=__z.W.mouths[{k}];return g.c.map((v,i)=>v+Math.cos({angle})*g.Q[3*i]+Math.sin({angle})*g.Q[3*i+1])}})()')

    def ball(self, i=0):
        return self.at(f'__z.W.balls[{i}].x')

    def fingers(self, kind, points):
        self.cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(points)]})

    def down(self, *p):
        self.note('down')
        if self.phone:
            self.fingers('touchStart', p)
        else:
            self.tab.mouse.move(*p[0])
            self.tab.mouse.down()

    def move(self, *p):
        if self.phone:
            self.fingers('touchMove', p)
        else:
            self.tab.mouse.move(*p[0])

    def up(self):
        self.note('up')
        if self.phone:
            self.fingers('touchEnd', [])
        else:
            self.tab.mouse.up()

    def tap(self, p):
        self.down(p)
        self.run(2)
        self.up()

    def drag(self, p, q, frames, let_go=True, hold=0, start=True):
        """Moves a finger from p to q with an even speed-up and slow-down."""
        if start:
            self.down(p)
            self.run(1)
        for i in range(1, frames + 1):
            u = i / frames
            self.move([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u])
            self.run(1)
        self.run(hold)
        if let_go:
            self.up()

    def flick(self, p, q, frames=5):
        self.drag(p, q, frames)

    def toy(self, kind):
        self.js(f"__z.tune.kind='{kind}'")


# Gestures. Each gets a Hand and touches a scene.
def off(p, x, y):
    return [p[0] + x, p[1] + y]


def alone(h, scene, seconds):
    h.scene(scene)
    h.run(int(60 * seconds))


def slow_drag(h, scene='fall', k=0):
    h.scene(scene)
    h.run(40)
    p = h.ring(k)
    h.drag(p, off(p, 90, -110), 70, hold=20)
    h.run(90)


def fast_drag(h, scene='fall', k=0):
    h.scene(scene)
    h.run(40)
    p = h.ring(k)
    h.drag(p, off(p, 110, -90), 9, let_go=False)
    h.drag(off(p, 110, -90), off(p, -60, 60), 9, let_go=False, start=False)
    h.drag(off(p, -60, 60), off(p, 60, 0), 9, start=False, hold=10)
    h.run(100)


def flick_portal(h, scene='fall', k=0):
    h.scene(scene)
    h.run(40)
    p = h.ring(k)
    h.flick(p, off(p, 90, -60), 5)
    h.run(140)


def together(h, scene='fall'):
    """Pulls one portal over the other and away again."""
    h.scene(scene)
    h.run(40)
    p, a, b = h.ring(0), h.at('__z.W.mouths[0].c'), h.at('__z.W.mouths[1].c')
    q = off(p, b[0] - a[0], b[1] - a[1])
    h.drag(p, q, 60, let_go=False, hold=20)
    h.drag(q, p, 60, start=False)
    h.run(60)


def two_fingers(h, scene='empty', k=0):
    """Turns a portal with two fingers, on a computer with the mouse at its rim."""
    h.scene(scene)
    h.run(30)
    p = h.ring(k)
    h.down(p)
    h.run(2)
    h.move(off(p, 12, 0))
    h.run(4)
    if h.phone:
        q = off(p, 12, 0)
        h.fingers('touchStart', [q, off(q, 100, 0)])
        for i in range(60):
            a = 1.6 * i / 60
            h.fingers('touchMove', [q, off(q, 100 * math.cos(a), 100 * math.sin(a))])
            h.run(1)
    else:
        for i in range(60):
            h.move(off(p, 12 + 60 * math.sin(i / 9), 40 * math.sin(i / 7)))
            h.run(1)
    h.run(10)
    h.up()
    h.run(60)


def throw(h, scene='empty', kind='ball', k=0, many=3):
    """Throws things through a portal by tapping its opening."""
    h.scene(scene)
    h.run(40)
    h.toy(kind)
    for _ in range(many):
        h.tap(h.at(f'__z.W.mouths[{k}].c'))
        h.run(45)
    h.run(90)


def rest(h, kind='cube', scene='empty'):
    """Throws a thing to the floor and waits until it lies still."""
    h.scene(scene)
    h.run(20)
    h.toy(kind)
    h.js('__z.tune.speed=3')
    w, _h = h.js('__z.view.size()')
    h.tap([w * 0.5, _h * 0.72])
    h.run(330)


def halfway(h, scene='empty', kind='ball'):
    """Pushes a thing into a portal, lets go halfway through, then pulls it through."""
    h.scene(scene)
    h.js("(()=>{const W=__z.W;W.G=[0,0,0]})()")
    h.run(20)
    h.js(f"(()=>{{const W=__z.W,g=W.mouths[0],n=[g.Q[2],g.Q[5],g.Q[8]],s=Math.sign(n.reduce((a,v,i)=>a+v*(__z.view.cam.at[i]-g.c[i]),0))||1;W.spawn('{kind}',g.c.map((v,i)=>v+s*n[i]*0.9),[0,0,0])}})()")
    h.run(10)
    a, b = h.ball(), h.at('__z.W.mouths[0].c')
    h.drag(a, b, 45, hold=25)
    h.run(60)
    c = h.ball()
    h.drag(c, off(c, 60, -40), 25, hold=10)
    h.run(60)


def shake(h, scene='fall', k=0):
    h.scene(scene)
    h.run(60)
    p = h.ring(k)
    h.down(p)
    h.run(1)
    for i in range(80):
        h.move(off(p, 70 * math.sin(i / 3), 45 * math.sin(i / 4.3)))
        h.run(1)
    h.up()
    h.run(120)


def rewind(h, scene='swing'):
    """Pauses, goes back by the slider, plays again."""
    h.scene(scene)
    h.run(150)
    h.js("document.querySelector('#play,#pause,.pause,[aria-label=Pause]')?.click()")
    h.note('pause')
    h.run(20)
    has = h.js("(()=>{const e=[...document.querySelectorAll('input[type=range]')].find(e=>e.offsetParent&&/time|back|rewind/i.test((e.getAttribute('aria-label')||'')+e.id));if(!e)return 0;e.id||='slide';window.__e=e;return 1})()")
    h.note('slider' if has else 'no slider found')
    if has:
        for i in range(30):
            h.js(f"(()=>{{const e=__e,a=+e.min,b=+e.max;e.value=b-(b-a)*{i / 60};e.oninput?.();e.dispatchEvent(new Event('input',{{bubbles:true}}))}})()")
            h.run(1)
    h.js("document.querySelector('#play,#pause,.pause,[aria-label=Play]')?.click()")
    h.note('play')
    h.run(120)


def switch(h):
    for s in ('swing', 'fall', 'dominoes', 'empty', 'sprinkler'):
        h.scene(s)
        h.run(50)


def look(h, scene='swing'):
    """Turns the camera while things move."""
    h.scene(scene)
    h.run(40)
    w, _h = h.js('__z.view.size()')
    h.drag([w * 0.9, _h * 0.2], [w * 0.3, _h * 0.35], 60, hold=5)
    h.run(60)


def pinch(h, scene='swing'):
    h.scene(scene)
    h.run(40)
    w, _h = h.js('__z.view.size()')
    if h.phone:
        m = [w * 0.5, _h * 0.85]
        h.fingers('touchStart', [off(m, -30, 0), off(m, 30, 0)])
        for i in range(60):
            d = 30 + 2.2 * i
            h.fingers('touchMove', [off(m, -d, 0), off(m, d, 0)])
            h.run(1)
        h.up()
    else:
        h.tab.mouse.move(w / 2, _h / 2)
        for i in range(30):
            h.tab.mouse.wheel(0, -60)
            h.run(2)
    h.run(40)


GESTURES = {
    'drag-slow': slow_drag,
    'drag-fast': fast_drag,
    'drag-moving': lambda h: slow_drag(h, 'swing'),
    'flick': flick_portal,
    'shake': shake,
    'together': together,
    'two-fingers': two_fingers,
    'two-fingers-fall': lambda h: two_fingers(h, 'fall'),
    'throw-ball': throw,
    'throw-swing': lambda h: throw(h, 'swing'),
    'throw-cube': lambda h: throw(h, 'fall', 'cube', 0, 2),
    'throw-doll': lambda h: throw(h, 'fall', 'person', 0, 1),
    'throw-rope': lambda h: throw(h, 'station', 'rope', 0, 2),
    'rest-ball': lambda h: rest(h, 'ball'),
    'rest-cube': rest,
    'rest-doll': lambda h: rest(h, 'person'),
    'rest-rope': lambda h: rest(h, 'rope'),
    'halfway-ball': halfway,
    'halfway-cube': lambda h: halfway(h, 'empty', 'cube'),
    'halfway-rope': lambda h: halfway(h, 'empty', 'rope'),
    'rewind': rewind,
    'switch': switch,
    'look': look,
    'pinch': pinch,
}


# Detectors. They work on the states as drawn.
RIM = 0.065
ROOM = np.array([4.4, 3.4, 4.3])


class Mouth:
    def __init__(self, a):
        a = np.array(a, float)
        self.c, self.Q, self.V, self.O = a[0:3], a[3:12].reshape(3, 3), a[12:15], a[15:18]
        self.dragged, self.driven = a[18:20] > 0

    def ring(self, n=64):
        a = np.arange(n) * 2 * np.pi / n
        return self.c + np.outer(np.cos(a), self.Q[:, 0]) + np.outer(np.sin(a), self.Q[:, 1])

    def rel(self, x):
        return self.Q.T @ (x - self.c)

    def at(self, x):
        return self.V + np.cross(self.O, x - self.c)

    def gap(self, x):
        p = self.rel(x)
        return math.hypot(math.hypot(p[0], p[1]) - 1, p[2])


def through(g, k, x, v):
    a, b = g[k], g[k ^ 1]
    y = b.c + b.Q @ a.rel(x)
    return y, b.Q @ (a.Q.T @ (v - a.at(x))) + b.at(y)


def spread(n, r=1):
    """Joins findings in neighbouring frames."""
    out = []
    for i in sorted(n):
        if out and i - out[-1][1] <= r:
            out[-1][1] = i
        else:
            out.append([i, i])
    return out


def detect(frames, notes):
    """Returns a list of findings (kind, first frame, last frame, strength, text)."""
    found = {}

    def hit(kind, who, n, much, text):
        found.setdefault((kind, who), []).append((n, much, text))

    loads = [n for n, t in notes if t.startswith('scene')]
    fresh = lambda n: any(0 <= n - l < 3 for l in loads)
    touch = [n for n, t in notes if t in ('down', 'up')]
    prev = None
    still = {}
    moves = {}
    for s in frames:
        n = s['n']
        g = [Mouth(m) for m in s['m']]
        balls = {b[0]: b for b in s['b'] if not b[10]}
        leaving = {b[0] for b in s['b'] if b[10]}  # these fade away
        if prev and s['paused'] == 0 and prev['paused'] == 0 and not fresh(n):
            pg, pb = prev['g'], prev['balls']
            dt = s['t'] - prev['t']
            G = np.array(s['G'])
            links = {}
            for a, b in s['links']:
                links.setdefault(a, []).append(b)
                links.setdefault(b, []).append(a)
            # portals
            near = np.linalg.norm(g[0].c - g[1].c) < 2.2
            deep = 2 * RIM - min(g[1].gap(p) for p in g[0].ring()) if near else -1
            if deep > 0.05:
                hit('rims overlap', 'r', n, deep, f'{deep:.2f} deep')
            for k in (0, 1):
                a, b = pg[k], g[k]
                step = np.linalg.norm(b.c - a.c - (a.V + b.V) / 2 * dt)
                if step > 0.02 + 0.3 * np.linalg.norm((a.V + b.V) / 2 * dt):
                    hit('portal jumps', k, n, step, f'portal {k} moves {step:.3f} more than its speed')
                dv = np.linalg.norm(b.V - a.V)
                other = np.linalg.norm(g[0].c - g[1].c) < 2.4
                let_go = any(0 <= n - t < 40 for t in touch)
                if not (b.dragged or b.driven or other or let_go) and dv > 0.35:
                    hit('portal kicked', k, n, dv, f'portal {k} changes its speed by {dv:.2f} with nothing near')
                moves.setdefault(('m', k), []).append((n, b.c.copy(), b.Q.copy()))
            for i, b in balls.items():
                x, v, r = np.array(b[1:4]), np.array(b[4:7]), b[7]
                if i not in pb:
                    continue
                q = pb[i]
                x0, v0 = np.array(q[1:4]), np.array(q[4:7])
                ahead = [(x0 + v0 * dt, v0)]
                for k in (0, 1):
                    ahead.append(through(pg, k, x0 + v0 * dt, v0))
                    ahead.append(through(pg, k, *ahead[-1]))
                miss = [np.linalg.norm(x - y) for y, _ in ahead]
                j = int(np.argmin(miss))
                dx = miss[j]
                dv = np.linalg.norm(v - ahead[j][1] - G * dt)
                dragged = i in s['hands'] or any(l in s['hands'] for l in links.get(i, []))
                rim = min(m.gap(x) for m in g)
                wall = np.any(np.abs(x) + r > ROOM - 0.06)
                hits = wall or rim < r + RIM + 0.08 or any(o != i and np.linalg.norm(np.array(p[1:4]) - x) < r + p[7] + 0.08 for o, p in balls.items())
                for k in (0, 1):  # neighbours behind a door
                    if not hits and m_in(g[k], x, r + 0.35):
                        y, _ = through(g, k, x, v)
                        hits = any(np.linalg.norm(np.array(p[1:4]) - y) < r + p[7] + 0.1 for o, p in balls.items())
                body = i in links
                if dx > 0.05 + (2.1 if hits else 0.35) * np.linalg.norm(v0) * dt and not (dragged and dx < 0.3):
                    hit('jump' + (' of a body' if body else ''), i, n, dx, f'{"bead" if body else "ball"} {i} moves {dx:.3f} away from its path, rim at {rim:.2f}, speed {np.linalg.norm(v0):.1f}')
                if dv > 0.8 and not hits and not dragged and not body and not (dv < 0.45 * dt / rim**1.5 * 8):
                    hit('kick', i, n, dv, f'ball {i} changes its speed by {dv:.2f} in the air, rim at {rim:.2f}')
                sp, sp0 = np.linalg.norm(v), np.linalg.norm(v0)
                if sp > 25:
                    hit('fast', i, n, sp, f'speed {sp:.0f}')
                # sizes
                if abs(b[8] - q[8]) > 0.25:
                    hit('size', i, n, abs(b[8] - q[8]), f'size {q[8]:.2f} -> {b[8]:.2f}')
                # inside things
                deep = np.max(np.abs(x) + r - ROOM)
                if b[11] and deep > 0.05:
                    hit('in the wall', i, n, deep, f'{deep:.2f} deep')
                if not body and rim < r + RIM - 0.05 and not dragged:
                    hit('in the rim', i, n, r + RIM - rim, f'{r + RIM - rim:.2f} deep in the rim')
                # hangs in the air: no motion although gravity is on and nothing supports it
                if np.linalg.norm(G) > 0.5 and np.linalg.norm(x - x0) < 1e-5 and not b[12] and not hits and not dragged and not body:
                    still[i] = still.get(i, 0) + 1
                    if still[i] > 12:
                        hit('hangs in the air', i, n, still[i], f'ball {i} at {np.round(x, 2)}')
                else:
                    still[i] = 0
                moves.setdefault(('b', i), []).append((n, x))
            for i, q in pb.items():
                if i not in balls and i not in leaving and np.all(np.abs(np.array(q[1:4])) < ROOM - 0.3) and q[8] > 0.4:
                    hit('vanishes', i, n, q[8], f'ball {i} disappears at {np.round(q[1:4], 2)}')
            for i, b in balls.items():
                if i not in pb and b[8] > 0.6 and touch and n - max([t for t in touch if t <= n] or [-99]) > 3:
                    hit('appears', i, n, b[8], f'ball {i} at full size')
            # arrows
            if s['pins'] and prev['pins'] and len(s['pins']) == len(prev['pins']) and s['cam'] == prev['cam']:
                P, O = np.array(s['pins']), np.array(prev['pins'])
                if np.allclose(P[:, :3], O[:, :3]):
                    size = lambda A: A[:, 3:] / (np.linalg.norm(A[:, 3:], axis=1, keepdims=True) + 6.5) * 0.85
                    d = np.linalg.norm(size(P) - size(O), axis=1)
                    # arrows close to a rim are faint
                    d *= np.array([min(1, max(0, (min(m.gap(p) for m in g) - 0.1) / 0.12)) for p in P[:, :3]])
                    if d.max() > 0.2:
                        w = int(d.argmax())
                        hit('arrow jumps', 'a', n, d.max(), f'{int((d > 0.2).sum())} arrows change by up to {d.max():.2f}, first at {np.round(P[w, :3], 1)}')
            elif s['pins'] and prev['pins'] and s['cam'] == prev['cam']:
                hit('arrows change', 'a', n, abs(len(s['pins']) - len(prev['pins'])), f'{len(prev["pins"])} -> {len(s["pins"])} arrows with a resting camera')
            c0, c1 = np.array(prev['cam']), np.array(s['cam'])
            dc = np.linalg.norm(c1[:3] - c0[:3])
            if dc > 0.6:
                hit('camera jumps', 'c', n, dc, f'by {dc:.2f}')
            if not all(np.all(np.isfinite(b[1:7])) for b in balls.values()):
                hit('not a number', 'n', n, 1, '')
        s['g'], s['balls'] = g, balls
        prev = s
    # trembling: the speed changes its direction in almost every frame, or the place goes back and forth
    for (what, i), L in moves.items():
        x = np.array([q[1] for q in L])
        n = [q[0] for q in L]
        if len(x) < 40:
            continue
        d1 = np.diff(x, axis=0)
        turn = np.einsum('ij,ij->i', d1[1:], d1[:-1])
        size = np.minimum(np.linalg.norm(d1[1:], axis=1), np.linalg.norm(d1[:-1], axis=1))
        back = (turn < 0) & (size > 1e-3)
        for a in range(0, len(back) - 30, 15):
            if back[a : a + 30].sum() >= 9:
                hit('trembles', what + str(i), n[a + 15], float(size[a : a + 30].max()), f'{"portal" if what == "m" else "ball"} {i} goes back and forth in {int(back[a : a + 30].sum())} of 30 frames, up to {size[a : a + 30].max():.4f}')
        if what == 'm':
            Q = np.array([q[2] for q in L])
            w = np.array([rotation(Q[j], Q[j + 1]) for j in range(len(Q) - 1)])
            turn = np.einsum('ij,ij->i', w[1:], w[:-1])
            size = np.minimum(np.linalg.norm(w[1:], axis=1), np.linalg.norm(w[:-1], axis=1))
            back = (turn < 0) & (size > 2e-3)
            for a in range(0, len(back) - 30, 15):
                if back[a : a + 30].sum() >= 9:
                    hit('trembles', 'q' + str(i), n[a + 15], float(size[a : a + 30].max()), f'portal {i} turns back and forth in {int(back[a : a + 30].sum())} of 30 frames, up to {size[a : a + 30].max():.4f} rad')
    out = []
    for (kind, who), L in found.items():
        for a, b in spread([q[0] for q in L], 4 if kind != 'trembles' else 20):
            part = [q for q in L if a <= q[0] <= b]
            top = max(part, key=lambda q: q[1])
            out.append({'kind': kind, 'from': a, 'to': b, 'at': top[0], 'much': round(float(top[1]), 4), 'text': top[2]})
    return sorted(out, key=lambda f: f['from'])


def m_in(m, x, near):
    p = m.rel(x)
    return math.hypot(p[0], p[1]) < 1.05 and abs(p[2]) < near


def rotation(A, B):
    R = B @ A.T
    return np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / 2


def flicker(frames):
    """Compares consecutive pictures. Finds parts of a picture that are in neither of its neighbours, not even shifted by
    some pixels as moving things are."""
    out = []
    # behind fast portals, and with a moving camera, the picture changes everywhere
    fast = {s['n'] for s, t in zip(frames[1:], frames) if s['cam'] != t['cam'] or any(math.hypot(*m[12:15]) > 1 or math.hypot(*m[15:18]) > 1 for m in s['m'])}
    P = [(s['n'], np.asarray(decode(s['pic']))) for s in frames if s.get('pic')]
    B, S = 12, 22
    for (n0, a), (n, b), (n1, c) in zip(P, P[1:], P[2:]):
        if n1 - n0 != 2 or n in fast:
            continue
        A, M, C = a.astype(int), b.astype(int), c.astype(int)
        odd = np.minimum(np.abs(M - A), np.abs(M - C)).max(axis=2) - np.abs(A - C).max(axis=2)
        h, w = odd.shape[0] // B * B, odd.shape[1] // B * B
        m = np.clip(odd[:h, :w], 0, None).reshape(h // B, B, w // B, B).mean((1, 3))
        best = (0, 0, 0)
        for y, x in np.argwhere(m > 6):
            y0, x0 = y * B, x * B
            part = b[y0 : y0 + B, x0 : x0 + B]
            miss = 1e9
            for q in (a, c):
                area = q[max(0, y0 - S) : y0 + B + S, max(0, x0 - S) : x0 + B + S]
                miss = min(miss, math.sqrt(cv2.matchTemplate(area, part, cv2.TM_SQDIFF).min() / (B * B * 3)))
            best = max(best, (miss, x0, y0))
        if best[0] > 20:
            out.append({'kind': 'flicker', 'from': n, 'to': n, 'at': n, 'much': round(best[0], 1), 'text': f'a part of the picture at ({best[1] + B // 2}, {best[2] + B // 2}) is in neither neighbour'})
    return out


def decode(url):
    return Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGB')


def sheet(frames, rows, path):
    """Saves one row of pictures for each part of the film. rows is a list of (title, frame numbers)."""
    by = {s['n']: s['pic'] for s in frames if s.get('pic')}
    out = []
    for title, ns in rows:
        ims = [(n, decode(by[n])) for n in ns if n in by]
        if not ims:
            continue
        w, h = ims[0][1].size
        row = Image.new('RGB', (w * len(ims) + 2 * (len(ims) - 1), h + 14), '#222')
        pen = ImageDraw.Draw(row)
        pen.text((4, 1), title, fill='#fff')
        for i, (n, im) in enumerate(ims):
            row.paste(im, (i * (w + 2), 14))
            pen.text((i * (w + 2) + 4, 18), str(n), fill='#ff0')
        out.append(row)
    if not out:
        return
    page = Image.new('RGB', (max(r.width for r in out), sum(r.height for r in out)), '#000')
    y = 0
    for r in out:
        page.paste(r, (0, y))
        y += r.height
    page.save(path, quality=85)


def play(new, name, seconds, windows=()):
    h = new()
    h.windows = [tuple(w) for w in windows]
    try:
        if name in GESTURES:
            GESTURES[name](h)
        else:
            alone(h, name, seconds)
        return h.frames, h.notes, h.errors + h.js('__clock.errors')
    finally:
        h.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('index', nargs='?', default=str(HERE.parent / 'index.html'))
    ap.add_argument('cases', nargs='*')
    ap.add_argument('--phone', action='store_true')
    ap.add_argument('--pc', action='store_true')
    ap.add_argument('--out', default='/tmp/watch/out')
    ap.add_argument('--seconds', type=float, default=8)
    ap.add_argument('--sheets', action='store_true')
    ap.add_argument('--film', action='store_true', help='pictures at 16 moments')
    ap.add_argument('--most', type=int, default=6, help='most findings to photograph per case')
    o = ap.parse_args()
    out = pathlib.Path(o.out)
    out.mkdir(parents=True, exist_ok=True)
    layouts = [True] if o.phone and not o.pc else [False] if o.pc and not o.phone else [True, False]
    table = open(out / 'table.txt', 'a')
    broken = False
    for phone in layouts:
        lay = 'phone' if phone else 'pc'
        with stage(o.index, phone) as new:
            cases = o.cases
            if not cases:
                h = new()
                cases = h.js('__z.LIB.map(s=>s.id)') + list(GESTURES)
                h.close()
            for name in cases:
                t0 = time.time()
                try:
                    frames, notes, errors = play(new, name, o.seconds)
                    found = detect(frames, notes)
                    found += [{'kind': 'error', 'from': 0, 'to': 0, 'at': 0, 'much': 1, 'text': e} for e in errors]
                    broken |= any(f['kind'] in ('error', 'not a number') for f in found)
                    # pictures: around the strongest findings of each kind, and two quiet parts
                    kinds = {}
                    for f in sorted(found, key=lambda f: -f['much']):
                        if f['kind'] != 'error' and len(kinds.setdefault(f['kind'], [])) < 2:
                            kinds[f['kind']].append(f)
                    show = sorted((f for L in kinds.values() for f in L), key=lambda f: f['at'])[: o.most]
                    rows = [(f'{f["kind"]}: {f["text"]}', list(range(max(0, f['at'] - 3), f['at'] + 5))) for f in show]
                    total = len(frames)
                    wins = [(r[1][0], r[1][-1]) for r in rows]
                    if o.sheets or o.film:
                        film = [int(total * (i + 0.5) / 16) for i in range(16)]
                        rows += [('film', film[:8]), ('film', film[8:])]
                        wins += [(n, n) for n in film]
                        for a in (total // 3, 2 * total // 3) if o.sheets else ():
                            rows.append(('quiet part', list(range(a, a + 8))))
                            wins.append((a, a + 11))
                    if wins:
                        again, _, _ = play(new, name, o.seconds, wins)
                        found += flicker(again)
                        for f in [f for f in found if f['kind'] == 'flicker'][:4]:
                            rows.append((f'flicker {f["much"]} {f["text"]}', list(range(f['at'] - 2, f['at'] + 4))))
                        sheet(again, rows, out / f'{name}.{lay}.jpg')
                    json.dump(frames, open(out / f'{name}.{lay}.states.json', 'w'), default=lambda v: v.tolist() if hasattr(v, 'tolist') else vars(v))
                    json.dump({'notes': notes, 'found': found, 'frames': total}, open(out / f'{name}.{lay}.json', 'w'), indent=1)
                    line = f'{name:18} {lay:5} {total:5} frames {time.time() - t0:5.0f} s'
                    lines = [line + ('' if found else '   nothing found')]
                    lines += [f'    {f["kind"]:18} frames {f["from"]}-{f["to"]}  {f["much"]:<8} {f["text"]}' for f in found[:14]]
                    if len(found) > 14:
                        lines.append(f'    and {len(found) - 14} more')
                except Exception as e:  # a gesture that fails must not stop the others
                    broken = True
                    lines = [f'{name:18} {lay:5} FAILED {str(e)[:300]}']
                print('\n'.join(lines), flush=True)
                table.write('\n'.join(lines) + '\n')
                table.flush()
    sys.exit(broken)


if __name__ == '__main__':
    main()
