"""Takes the preview pictures of all scenes and writes them to thumbs.json,
or only of the ones named. Run build.py before and after."""
import base64
import io
import json
import sys

from PIL import Image

from see import page

# time of the picture in seconds, where it differs from one second
TIME = dict(
    launch=0.8, slam=1.9, plop=1.9, stop=2.3, shape=6.7, twist=1.4, station=3.2, empty=0.1,
    sprinkler=5.0, leak=1.2, self=4.4, rope=1.5, dominoes=0.1,
    swing=2.2, side=1.3, tumble=2.6, wells=1.6, pendulum=1.2,
)
pictures = json.load(open('thumbs.json')) if sys.argv[1:] else {}
with page(w=480, h=360, scale=1.5, touch=False) as tab:
    tab.evaluate("document.body.classList.add('bare'); __z.dims(false)")
    for name in sys.argv[1:] or tab.evaluate('__z.LIB.map(s => s.id)'):
        tab.evaluate(f"__z.load('{name}'); __z.run({TIME.get(name, 1.0)})")
        if name != 'well':
            tab.evaluate('__z.view.home(...(s => [s.view[0], s.view[1], s.view[2] * .8, s.look])(__z.LIB.find(s => s.id == "%s")))' % name)
        tab.evaluate('__z.scale = 2; __z.render(.4)')
        tab.wait_for_timeout(250)
        tab.evaluate('__z.render(.02)')
        tab.screenshot(path='/tmp/t.png')
        picture = Image.open('/tmp/t.png').convert('RGB').resize((320, 240), Image.LANCZOS)
        data = io.BytesIO()
        picture.save(data, 'WEBP', quality=62, method=6)
        pictures[name] = 'data:image/webp;base64,' + base64.b64encode(data.getvalue()).decode()
json.dump(pictures, open('thumbs.json', 'w'))
print(len(pictures), 'pictures')
