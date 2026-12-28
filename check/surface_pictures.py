"""Compares pictures of the same room with flat and with curved openings.

Only the rings are real. The surface on which the rays change from one portal's coordinates to the other's can have any shape,
so every picture has to stay the same when it changes. The script stops a room, draws it with flat openings and with curved
ones up to the half-sphere, from the same place, and counts the pixels that differ by more than 3 of 255. The curved openings
are drawn as thin glass, which the script switches off in its own copy of the page.

    python3 check/surface_pictures.py [folder for the pictures] [names of rooms]

The folder gets a picture for each room: with flat openings, with a half-sphere, and the differences.
"""
import math
import pathlib
import sys
import tempfile

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / 'src'))
import see  # noqa: E402

OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
ONLY = sys.argv[2:]
ANGLES = [-math.pi / 2, -0.7, 0.7, math.pi / 2]
GLASS = 'veil += clear * (tint * (ink[side].rgb * .8 + .12) + light);'
SIZE = (480, 384)

SETUP = """() => {
  const { W, view } = __z, F = Field, { add, sc, cr } = F, unit = v => sc(v, 1 / Math.hypot(...v));
  view.arrows = view.trail = 0;
  window.room = (a, A, b, B, things = []) => {
    __z.load('empty');
    W.bend = 0;
    for (const E of W.emitters) E.on = false;
    W.balls = []; W.links = [];
    W.setMouth(0, a, F.turn(...A)); W.setMouth(1, b, F.turn(...B));
    W.begin();
    for (const [kind, x, o] of things) W.spawn(kind, x, [0, 0, 0], o);
    for (const q of W.balls) q.size = 1;
    W.refresh();
  };
  window.eye = (at, to, up = [0, 0, 1]) => {
    const f = unit(add(to, at, -1)), R = unit(cr(f, up));
    Object.assign(view.cam, { at, f, R, U: cr(R, f), dist: Math.hypot(...add(to, at, -1)), ride: null, w: [] });
  };
  // the place `h` in front of the middle of the ring k and `s` beside it
  window.front = (k, h, s = 0) => {
    const { c, Q } = W.mouths[k];
    return [0, 1, 2].map(i => c[i] + h * Q[3 * i + 2] + s * Q[3 * i]);
  };
}"""
DRAW = """angle => {
  const { W, view } = __z;
  W.bend = -angle; W.refresh();
  view.render(9); view.render(9);
  const g = document.querySelector('canvas').getContext('webgl2'), X = g.drawingBufferWidth, Y = g.drawingBufferHeight, a = new Uint8Array(4 * X * Y);
  g.readPixels(0, 0, X, Y, g.RGBA, g.UNSIGNED_BYTE, a);
  return [X, Y, W.cut, Array.from(a)];
}"""
X90, Y90 = '[[1, 0, 0], Math.PI / 2]', '[[0, 1, 0], Math.PI / 2]'
UP, DOWN = '[[1, 0, 0], 0]', '[[1, 0, 0], Math.PI]'
ROOMS = {
    'cube half through': "__z.load('swing'); __z.W.bend = 0; __z.run(1); eye([-2, -5, 1], [-2, 0, .3])",
    'cube half through, seen at blue': "__z.load('swing'); __z.W.bend = 0; __z.run(1); eye([3, -3.4, -1.4], [1.9, 0, -3.2])",
    'ball between the surfaces': f"room([-1.8, 0, 0], {X90}, [1.8, 0, 0], {Y90}); W.ball(front(0, .45, .2), [0, 0, 0], 2); W.ball(front(1, .4), [0, 0, 0], 3); "
    "W.ball(front(0, -.4, -.3), [0, 0, 0], 4); W.balls.forEach(b => b.size = 1); eye([0, -6, 1.5], [0, 0, 0])",
    'cube between the surfaces': f"room([-1.8, 0, 0], {X90}, [1.8, 0, 0], {Y90}, [['cube', [-1.8, -.8, 0], {{ hue: 3 }}], ['cube', [2.7, 0, .2], {{ hue: 2 }}]]); eye([0, -5, 2], [0, 0, 0])",
    'low above the floor': f"room([-1.8, 0, -4], {DOWN}, [1.8, 0, 0], {Y90}, [['ball', [-3.2, -1, -4.1], {{ hue: 2 }}]]); eye([-.6, -4, -1.5], [-.6, 0, -3])",
    'low above the floor, bulging up': f"room([-1.8, 0, -4], {UP}, [1.8, 0, -2], {Y90}, [['cube', [-1.8, 0, -3.4], {{ hue: 2 }}]]); eye([0, -4.5, 0], [0, 0, -2.8])",
    'through a portal to the floor': f"room([-1.8, 0, -4], {DOWN}, [1.5, .5, -1], {X90}); eye([1.6, -2.2, -.6], [1.5, 0, -1])",
    'close to a wall': f"room([-4, 0, 0], [[0, 1, 0], -Math.PI / 2], [1.8, 0, 0], {UP}, [['ball', [-3.5, 0, 1.5], {{ hue: 2 }}]]); eye([0, -3.5, 1.5], [-2.2, 0, 0])",
    'out of a wall': f"room([-4, 0, 0], [[0, 1, 0], -Math.PI / 2], [1.8, 0, 0], {X90}); eye([1.4, 2.2, .3], [1.8, 0, 0])",
    'wheel': "__z.load('wheel'); __z.W.bend = 0; __z.run(1.5)",
    'pendulum': "__z.load('pendulum'); __z.W.bend = 0; __z.run(1.1)",
    'the camera between the surfaces': f"room([-1.8, 0, 0], {X90}, [1.8, 0, 0], {Y90}, [['cube', [0, .5, .4], {{ hue: 3 }}], ['ball', [-1.7, -1.3, .1], {{ hue: 2 }}]]); eye(front(0, .5, .2), [0, .5, .2])",
    'the same, towards the ring': f"room([-1.8, 0, 0], {X90}, [1.8, 0, 0], {Y90}, [['cube', [.6, 0, .4], {{ hue: 3 }}], ['ball', [-1.7, -1.3, .1], {{ hue: 2 }}]]); eye(front(0, .6, -.2), front(0, 0))",
    'the same, just above the floor': f"room([-1.8, 0, -3.7], {DOWN}, [1.8, 0, -1], {Y90}, [['cube', [0, .5, -4], {{ hue: 3 }}]]); eye(front(0, .45, .2), [1, .5, -4])",
    'rings side by side': f"room([-1.12, 0, 0], {UP}, [1.12, 0, 0], {UP}, [['ball', [-1, 0, .4], {{ hue: 3 }}], ['ball', [1.3, 0, -.5], {{ hue: 2 }}]]); eye([.6, -5, 2], [0, 0, 0])",
    'rings one above the other': f"room([0, 0, -.6], {UP}, [.2, 0, .6], {UP}, [['ball', [-.2, 0, -.3], {{ hue: 3 }}]]); eye([1.5, -5, 1.5], [0, 0, 0])",
    'rings face to face': f"room([-.8, 0, 0], {Y90}, [.8, 0, 0], [[0, 1, 0], -Math.PI / 2], [['ball', [0, 0, 0], {{ hue: 3 }}]]); eye([1.5, -5, 1.5], [0, 0, 0])",
}

with tempfile.TemporaryDirectory() as folder:
    html = (ROOT / 'index.html').read_text()
    assert html.count(GLASS) == 1
    pathlib.Path(folder, 'index.html').write_text(html.replace(GLASS, 'tint = 0.;'))
    see.ROOT = folder
    with see.page(*SIZE, 1, True, False) as tab:
        tab.evaluate(SETUP)
        tab.evaluate('window.W = __z.W')

        def draw(angle):
            w, h, cut, a = tab.evaluate(DRAW, angle)
            return cut, np.array(a, np.uint8).reshape(h, w, 4)[::-1, :, :3]

        print('pixels that differ by more than 3 of 255, of', SIZE[0] * SIZE[1])
        worst = 0
        for name, setup in ROOMS.items():
            if ONLY and not any(o in name for o in ONLY):
                continue
            tab.evaluate(f'() => {{ {setup}; }}')
            flat, row = draw(0)[1], []
            again = int((np.abs(flat.astype(int) - draw(0)[1]).max(2) > 3).sum())
            line = f'{name:34}'
            for angle in ANGLES:
                cut, a = draw(angle)
                d = np.abs(a.astype(int) - flat).max(2)
                bad = d > 3
                n = int(bad.sum())
                worst = max(worst, n)
                line += f'  {cut:+.2f}: {n:5}'
                if n:
                    y, x = np.nonzero(bad)
                    line += f' (x {x.min()}-{x.max()}, y {y.min()}-{y.max()}, up to {d.max()})'
                row += [a, np.repeat(np.minimum(255, 8 * d)[..., None], 3, 2).astype(np.uint8)]
            print(line + (f'  flat again: {again}' if again else ''), flush=True)
            if OUT:
                OUT.mkdir(exist_ok=True)
                Image.fromarray(np.hstack([flat, row[0], row[1], row[6], row[7]])).save(OUT / (name.replace(' ', '_').replace(',', '') + '.png'))
        print('largest number:', worst)
