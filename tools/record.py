"""Records a scene of the page as a video, frame by frame, without buttons.

    python3 tools/record.py SCENE FILE.mp4 [--seconds 8] [--fps 60] [--width 1920] [--height 1080]
                            [--start 0] [--arrows 1] [--view YAW,PITCH,ZOOM] [--run "JAVASCRIPT"]

The speed of the computer has no influence on the result. The script needs Python with playwright and Pillow, Google
Chrome and ffmpeg. With --run a line of JavaScript is executed after loading the scene, for example
"__z.W.bend = 1.5" for half-sphere portals. `node tools/export.js` lists the scenes.
"""
import argparse
import pathlib
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'src'))
from see import page  # noqa: E402

a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
a.add_argument('scene')
a.add_argument('file')
for name, value in [('seconds', 8.0), ('start', 0.0)]:
    a.add_argument('--' + name, type=float, default=value)
for name, value in [('fps', 60), ('width', 1920), ('height', 1080), ('arrows', 1)]:
    a.add_argument('--' + name, type=int, default=value)
a.add_argument('--view')
a.add_argument('--run', default='')
a = a.parse_args()

with page(w=a.width, h=a.height, scale=1, touch=False) as tab:
    tab.evaluate(f"document.body.classList.add('film'); __z.load('{a.scene}'); __z.view.arrows = {a.arrows}; {a.run}")
    if a.view:
        tab.evaluate(f'__z.view.home({a.view}, (__z.LIB.find(s => s.id == "{a.scene}") || {{}}).look)')
    tab.evaluate(f'__z.run({a.start}); __z.scale = 1; __z.render(.3)')
    film = subprocess.Popen(
        ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(a.fps), '-i', '-',
         '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', a.file],
        stdin=subprocess.PIPE,
    )
    count = round(a.seconds * a.fps)
    for i in range(count):
        steps = (i + 1) * 60 // a.fps - i * 60 // a.fps  # the simulation always takes steps of 1/60 s
        tab.evaluate(f'__z.run({steps / 60}); __z.render({1 / a.fps})')
        film.stdin.write(tab.screenshot(type='jpeg', quality=95))
        if i % a.fps == 0:
            print(f'{i / a.fps:.0f} of {a.seconds:.0f} s', flush=True)
    film.stdin.close()
    film.wait()
