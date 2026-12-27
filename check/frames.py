"""Draws every picture of the sheet's scenarios at 30 a second and looks for jumps: pictures that differ from the one
before much more than their neighbours do. The step from the last picture to the first one counts, too. It only lists them: a
sheet that opens quickly is among them.

    python3 check/frames.py [scenario ...]
"""
import io
import pathlib
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'src'))
from see import page

only = sys.argv[1:]
with page(w=412, h=860, scale=1, touch=True) as t:
    t.evaluate('__z.openSheet(true)')
    box = t.evaluate("(()=>{const r=document.querySelector('#sheet canvas').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()")
    for s in t.evaluate('__z.sheet.list.map(s=>[s.id,s.T,!!s.pick])'):
        for other in [False, True][: 1 + s[2]]:
            if only and s[0] not in only:
                continue
            n = round(s[1] * 30)
            P = []
            for i in range(n):
                t.evaluate(f"__z.sheet.set('{s[0]}',{i / 30},{str(other).lower()})")
                P.append(np.asarray(Image.open(io.BytesIO(t.screenshot(clip=box))).convert('L').reduce(2), np.int16))
            P = np.array(P)
            # patches of 10 by 10 pixels, the change of each one from picture to picture
            h, w = P.shape[1] // 10 * 10, P.shape[2] // 10 * 10
            d = abs(P - np.roll(P, 1, 0))[:, :h, :w].reshape(n, h // 10, 10, w // 10, 10).mean((2, 4))
            near = np.max([np.roll(d, k, 0) for k in (-3, -2, 2, 3)], 0)
            hit = d - 1.6 * near
            bad = [i for i in range(n) if hit[i].max() > 14]
            print(f"{s[0]}{' (2)' if other else ''}: {n} pictures, sharpest change {hit.max():.0f}, jumps:", ', '.join(f'{i / 30:.2f} s ({hit[i].max():.0f} at {tuple(int(v) * 20 for v in np.unravel_index(hit[i].argmax(), hit[i].shape)[::-1])})' for i in bad[:14]) or 'none')
