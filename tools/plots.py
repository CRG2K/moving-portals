"""Draws the graphs in graphs/ from the files in data/. Run it with: python3 tools/plots.py

It needs matplotlib and numpy. Each graph is saved as SVG for editing and as PNG for a video, dark on 1920x1080 pixels.
"""
import csv
import pathlib

import matplotlib
import numpy as np

matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.tri import Triangulation

ROOT = pathlib.Path(__file__).parent.parent
SURFACE, INK, DIM, GRID = '#191919', '#efefef', '#9c9c9c', '#383838'
BLUE, ORANGE = '#338ced', '#e76624'
RAMP = ['#cfe3fb', '#9cc6f7', '#69a9f2', '#338ced', '#1f69ba']  # from the lowest to the highest place of the other portal
plt.rcParams.update({
    'font.family': ['Inter', 'DejaVu Sans'], 'font.size': 17, 'figure.facecolor': SURFACE, 'axes.facecolor': SURFACE,
    'savefig.facecolor': SURFACE, 'text.color': INK, 'axes.labelcolor': DIM, 'xtick.color': DIM, 'ytick.color': DIM,
    'axes.edgecolor': GRID, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.grid': True, 'grid.color': GRID,
    'grid.linewidth': 1, 'svg.fonttype': 'path', 'axes.axisbelow': True,
})


def table(name):
    with open(ROOT / 'data' / name) as f:
        rows = list(csv.reader(f))
    return rows[0], np.array(rows[1:], float)


def canvas(title, note):
    fig, ax = plt.subplots(figsize=(19.2, 10.8), dpi=100)
    fig.subplots_adjust(left=0.08, right=0.84, top=0.82, bottom=0.11)
    fig.text(0.08, 0.93, title, fontsize=30, fontweight='semibold', va='center')
    fig.text(0.08, 0.873, note, fontsize=18, color=DIM, va='center')
    ax.tick_params(length=0, pad=8)
    return fig, ax


def save(fig, name):
    for kind in ('svg', 'png'):
        fig.savefig(ROOT / 'graphs' / f'{name}.{kind}')
    plt.close(fig)


head, d = table('stop.csv')
fig, ax = canvas('A portal stops while the ball goes through', 'Speed of the ball afterwards, for five heights of the other portal')
places = ['2 lower', '1 lower', 'same height', '1 higher', '2 higher']
for i, (colour, place) in enumerate(zip(RAMP, places)):
    ax.plot(d[:, 0], 100 * d[:, i + 1], color=colour, lw=2.5, solid_capstyle='round')
    ax.annotate(f'other portal {place}', (d[-1, 0], 100 * d[-1, i + 1]), xytext=(12, 0), textcoords='offset points', va='center', fontsize=16, color=INK)
half = 100 * d[np.argmin(abs(d[:, 0])), 3]
ax.plot([0], [half], 'o', ms=12, color=RAMP[2], mec=SURFACE, mew=2)
ax.annotate(f'exactly halfway: {half:.0f}%', (0, half), xytext=(16, -20), textcoords='offset points', fontsize=18, color=INK)
ax.axvline(0, color=DIM, lw=1, ls=(0, (4, 4)))
ax.set_xlabel('height of the ball above the place where the portal stops, in portal radii')
ax.set_ylabel('speed of the ball, % of the speed of the portal')
ax.set_xlim(-1, 0.9)
save(fig, 'stop')

head, d = table('height.csv')
fig, ax = canvas('The height of the other portal decides', 'The portal stops when it is halfway over the ball')
ax.plot(d[:, 0], 100 * d[:, 1], color=BLUE, lw=2.5)
ax.plot([0], [half], 'o', ms=12, color=BLUE, mec=SURFACE, mew=2)
ax.annotate(f'same height: {half:.0f}%', (0, half), xytext=(14, 12), textcoords='offset points', fontsize=18, color=INK)
ax.set_xlabel('height of the other portal above the place where the first one stops, in portal radii')
ax.set_ylabel('speed of the ball, % of the speed of the portal')
ax.set_xlim(-2.4, 2.4)
ax.set_ylim(0, 105)
save(fig, 'height')

head, d = table('fall.csv')
fig, ax = canvas('A ball falls from one portal into the other', 'With gravity through the portals it keeps its energy, without it the ball gets faster on every lap')
for i, (colour, word) in enumerate([(BLUE, 'gravity goes\nthrough the portals'), (ORANGE, 'gravity as in\nthe games')]):
    ax.plot(d[:, 0], d[:, i + 1], color=colour, lw=2.5)
    ax.annotate(word, (d[-1, 0], d[-1, i + 1]), xytext=(12, 0), textcoords='offset points', va='center', fontsize=17, color=INK)
ax.set_xlabel('time in seconds')
ax.set_ylabel('speed in portal radii per second')
ax.set_xlim(0, d[-1, 0])
ax.set_ylim(0)
save(fig, 'fall')

for name, title, rings in [
    ('field_above', 'Gravity around two portals, one above the other', [((-1, -1.55), (1, -1.55), ORANGE), ((-1, 1.55), (1, 1.55), BLUE)]),
    ('field_sideways', 'Gravity comes out of the blue portal sideways', [((0, -1.55), (2, -1.55), ORANGE), ((-1.55, 0), (-1.55, 2), BLUE)]),
]:
    head, d = table(name + '.csv')
    fig, ax = canvas(title, 'Upright cut through the middle of both portals. Longer arrows mean stronger gravity, thin lines join places of equal potential energy')
    fig.subplots_adjust(left=0.2, right=0.8, top=0.83, bottom=0.05)
    keep = (np.round(d[:, 0] / 0.4, 3) % 1 == 0) & (np.round(d[:, 1] / 0.4, 3) % 1 == 0) & (abs(d[:, 0]) <= 4) & (abs(d[:, 1]) <= 3.3)
    q = d[keep]
    size = np.hypot(q[:, 2], q[:, 4])
    s = np.minimum(1, 1.6 / np.maximum(size, 1e-9))
    ax.quiver(q[:, 0], q[:, 1], q[:, 2] * s, q[:, 4] * s, color='#cfd6d8', angles='xy', scale_units='xy', scale=4.2, width=0.0022, headwidth=4.5, pivot='middle')
    # lines of equal potential energy, every half radius of ordinary height
    # the potential is different on the two sides of an opening, so triangles across an opening are left out
    grid = Triangulation(d[:, 0], d[:, 1])
    x, z = d[grid.triangles, 0], d[grid.triangles, 1]
    across = np.zeros(len(x), bool)
    for a, b, _ in rings:
        u, t = (x, z) if a[0] == b[0] else (z, x)
        level, low, high = (a[0], a[1], b[1]) if a[0] == b[0] else (a[1], a[0], b[0])
        across |= (u.min(1) < level) & (u.max(1) > level) & (t.max(1) > low) & (t.min(1) < high)
    grid.set_mask(across)
    ax.tricontour(grid, d[:, 5], levels=np.arange(-4.5, 4.51, 0.5), colors='#5b7f8c', linewidths=1.3, linestyles='solid')
    for a, b, colour in rings:
        ax.plot(*zip(a, b), color=colour, lw=4, solid_capstyle='round', marker='o', ms=13)
    ax.set_aspect('equal')
    ax.set_xlim(-4.2, 4.2)
    ax.set_ylim(-3.5, 3.5)
    ax.axis('off')
    save(fig, name)
print('graphs written')
