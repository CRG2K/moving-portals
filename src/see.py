"""Opens index.html in a headless browser for screenshots and tests."""
import contextlib
import pathlib
import socket
import subprocess
import time

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent.resolve()
BROWSER_OPTIONS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']


def report(message):
    text = message.text
    if message.type in ('error', 'warning') and 'GPU stall' not in text and '404' not in text:
        print('console:', text[:600])


@contextlib.contextmanager
def page(w=360, h=740, scale=1.5, test=True, touch=True, plane=False):
    """Serves the folder of index.html and yields the loaded page in 3D, or in 2D with plane=True. With test=True the animation loop is off."""
    with socket.socket() as s:
        s.bind(('', 0))
        port = s.getsockname()[1]
    server = subprocess.Popen(
        ['python3', '-m', 'http.server', str(port), '--directory', str(ROOT)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(0.8)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='chrome', args=BROWSER_OPTIONS)
            context = browser.new_context(
                viewport={'width': w, 'height': h}, device_scale_factor=scale, has_touch=touch, is_mobile=touch
            )
            tab = context.new_page()
            tab.on('pageerror', lambda e: print('error in the page:', str(e)[:600]))
            tab.on('console', report)
            if test:
                tab.add_init_script('window.__test = 1')
            tab.goto(f'http://127.0.0.1:{port}/index.html')
            tab.wait_for_function('window.__z', timeout=30000)
            tab.evaluate(f'__z.dims({str(plane).lower()})')
            yield tab
            browser.close()
    finally:
        server.kill()


class Film:
    """Collects screenshots and saves them as a single picture."""

    def __init__(self, tab):
        self.tab = tab
        self.images = []

    def shot(self):
        self.tab.evaluate('__z.render(.3)')
        self.tab.wait_for_timeout(420)
        self.tab.evaluate('__z.render(.3)')
        self.tab.screenshot(path='/tmp/f.png')
        self.images.append(Image.open('/tmp/f.png').convert('RGB'))

    def save(self, path, columns=6, width=360):
        small = [im.resize((width, int(im.height * width / im.width))) for im in self.images]
        height = small[0].height
        rows = -(-len(small) // columns)
        sheet = Image.new('RGB', (width * min(columns, len(small)), height * rows))
        for i, im in enumerate(small):
            sheet.paste(im, (i % columns * width, i // columns * height))
        sheet.save(path)
