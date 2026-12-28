"""Builds index.html: inserts the shaders, the scripts and the preview pictures into page.html."""
import base64
import io
import pathlib
import re

from PIL import Image

HERE = pathlib.Path(__file__).parent

read = lambda name: (HERE / name).read_text()
script = lambda name: re.split(r'if ?\(typeof module', read(name))[0]  # drops the export for Node.js
shader = lambda name: read(name).replace('@@COMMON@@', read('common.glsl'))

def picture(found):
    """The middle of a graph, without its title, as part of the page."""
    out = io.BytesIO()
    Image.open(HERE.parent / found[1]).crop((450, 175, 1470, 1030)).save(out, 'webp', quality=88)
    return 'src="data:image/webp;base64,' + base64.b64encode(out.getvalue()).decode() + '"'


parts = {
    'FS': shader('shader.glsl'),
    'LV': read('lines.vert'),
    'LF': shader('lines.frag'),
    'PF': read('post.frag'),
    'FIELD': script('field.js') + script('../core/core.plain.js') + script('core.js'),
    'WORLD': script('world.js'),
    'SCENES': script('scenes.js'),
    'VIEW': script('view.js'),
    'FLAT': script('plane.js') + script('flatland.js'),
    'SHEET': script('sheet.js'),
    'SHEETDATA': read('sheet.json').rstrip()[:-1] + ', "turn": ' + read('turning.json') + '}',
    'THUMBS': read('thumbs.json'),
    'THEORY': re.sub(r'src="(graphs/[^"]+)"', picture, read('theory.html')),
    'CORE': base64.b64encode((HERE.parent / 'core' / 'core.wasm').read_bytes()).decode(),
    'PAGE': read('page.js'),
}
page = read('page.html')
for name, text in parts.items():
    page = page.replace('@@' + name + '@@', text)
(HERE.parent / 'index.html').write_text(page)
print(len(page), 'characters')
