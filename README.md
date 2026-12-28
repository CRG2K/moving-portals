# Moving portals

This is a simulation of a pair of portals in an ordinary room, in 2D and in 3D. You decide how the portals move: they slide, speed up, stop, or follow your finger, and in 3D they also spin and tumble. The simulation computes the gravity bent by the portals, the pull of a portal speeding up or braking, and the motion of cubes, balls and ropes going through.

**[Try it in the browser](https://claude.ai/artifact/4etKwv61nTDrUfJoszJwRt).** You can also download `index.html` and open it. It is a single file and works offline, on a phone too.

The page opens in 2D. The darts and the glow show how a body at rest accelerates at every point. Below, a portal comes down over a block, on the left with a straight opening and on the right with a half circle. The two sides are computed separately.

![A portal comes down over a block, with a straight opening and with a half circle. The block moves in the same way.](clips/fast_portal_2d.gif)

## Results

### A portal stops halfway over a cube

The orange portal comes down over resting cubes at constant speed and stops. Afterwards we compare the speed of each cube with the speed of the portal.

| Place of the cube when the portal stops | Speed of the cube |
|---|---|
| already 0.45 radii through | 81% |
| exactly halfway | 50% |
| still 0.45 radii below | 22% |

If the portal continues until the cube is far behind it, the cube comes out at the full speed.

![A portal stops while three cubes go through. They come out at 81%, 50% and 22% of its speed.](clips/stopped_halfway.gif)

We measured these values with the other portal resting at the height where the first one stops. If we put the other portal one radius higher, the cube in the middle gets 30%. One radius lower it gets 73%.

![Speed of the ball for different stopping places and heights of the other portal](graphs/stop.png)

A braking portal pulls on everything nearby, because the two sides of its opening have to agree on the forces. The pull slows down cubes on both sides. Its strength depends on the height difference between the portals, as it does for gravity.

### A flat opening and a half-sphere

Only the ring matters. A flat disc or a half-sphere on the same ring must give the same motion. The simulation does not assume this. It joins the fields of both sides on the chosen surface, and things cross there. We ran all 22 scenes in 3D for 5 seconds with a flat opening and with a half-sphere to either side.

- In 19 scenes all things stay within 1.1% of the radius of the ring of each other.
- In `launch` the difference is up to 5% until the block hits the wall. With 16 times smaller time steps it is 0.07%. The block hits the wall with a flat side, so a tiny difference in its angle decides how it bounces off, and afterwards the runs go different ways.
- In `slam` the difference reaches 16% after the block has landed.
- In `tumble` it reaches 24%. With 4 times smaller time steps it is 1.7%.

In 2D the accelerations for straight openings and half circles agree to about 6 digits. In five of the eight scenes all things stay within 0.1% of half the width of the opening. In `fast`, `slow` and `cut` the difference reaches 8%, 20% and 22% after the block has landed or has been cut. `node check/surface.js` and `node check/plane_scenes.js` repeat these comparisons.

### A ball falling from one portal into the other

With gravity passing through the portals the ball keeps its energy and returns to the same speed on every lap. If we use the same gravity everywhere, as the games do, the ball gets faster on every lap.

![Speed of the ball over 20 seconds, with both kinds of gravity](graphs/fall.png)

### Gravity around the portals

Between two portals placed one above the other gravity is weak, and close to them it points back. Above the upper portal and below the lower one it is about twice as strong.

![Gravity and lines of equal potential energy around the portals](graphs/field_above.png)

## Moving the portals

In 2D, drag portals and things with the finger or the mouse. A tap or a click drops a ball, a cube or a domino. The mouse wheel turns the portal under the pointer. The settings change the opening, gravity and the speed of time.

In 3D, drag a portal by its ring to move it. Drag empty space to turn the view, and zoom with two fingers or the mouse wheel. Close to a wall or the floor it turns flat and sticks to it. Double-tap the ring to open the settings of the portal. There you choose

- how it spins: like a wheel, head over heels, or like a door
- how it moves: up and down, sideways, forward and back, around the room, drop, sudden stop, swing, shake
- its speed, distance, place and direction in numbers

The settings of the room are gravity, bounce, air resistance, the speed of time and the size of the room. Two settings apply to both portals:

| Setting | Effect |
|---|---|
| Gravity goes through | Switched off, gravity is the same everywhere, as in the games |
| 2D / 3D | Switches between the plane and the room. The plane is a simulation of its own (`src/plane.js`, `src/flatland.js`) with its own scenes |
| Bulge | Changes the opening from a flat disc to a half-sphere |

For your own motions, write a function of the time. Added to `examples/gravity.js`, these lines let the first portal go round in a circle:

```js
// c: offset from the place of the portal, R: rotation matrix (optional)
room.PATHS.circle = t => ({ c: [Math.cos(t), 0, Math.sin(t)] });
room.move(0, { prog: 'circle' });
```

## Material for a video

You are welcome to use everything here, with or without changes.

- **Comparisons.** The files `clips/compare_*.mp4` show two or three simulations next to each other, one with flat openings and the others with bulging ones, and the largest difference so far. We computed the 2D ones with 4 times smaller time steps than the page.
- **Clips.** `clips/` also contains single scenes with 1280x720 pixels. The names of the 2D ones begin with `plane_`. To record a scene in another format, run for example

      python3 tools/record.py shape shape.mp4 --seconds 10 --width 3840 --height 2160
      python3 tools/record.py fast fast.mp4 --plane --width 1080 --height 1080

  The script draws frame by frame, so the video is smooth on a slow computer too. `sh tools/clips.sh` records all clips again.
- **Graphs.** `graphs/` contains every graph as SVG and as PNG with 1920x1080 pixels. The numbers are in `data/`. After a change, run `node tools/measure.js` and `python3 tools/plots.py`.
- **Your own renderer.** To draw a scene with other software, write the positions of the portals and cubes for each frame to a file:

      node tools/export.js stop 5 60 > stop.json

  A portal has a centre `c` and a 3x3 matrix `Q` with its axes in the columns. A point with the coordinates (a, b, c) along these axes at one portal is the same place as the point with these coordinates at the other portal.
- **Screen recording.** Add the name of a scene to the address, for example `index.html#shape`. `#sheet-spin` opens the sheet with the spinning portal. `H` hides the buttons, `G` switches the arrows, `Space` stops the time, `,` and `.` go back and forth step by step.

The 2D scenes:

| Name | Scene |
|---|---|
| `fast` | A portal slams down over a block on a pedestal, and the block flies out of the other one |
| `slow` | The same with a slower portal, and the block only plops out |
| `cut` | The end of the opening comes down on the middle of the block and cuts it in two |
| `half` | A portal stops halfway over a block |
| `endless` | A ball and a block fall through again and again |
| `beside` | A ball falls into one portal and rises out of the other |
| `wall` | Balls fall into the floor and come out of the wall |
| `free` | An empty room to play with |

`node tools/export.js` lists the 3D scenes:

| Name | Scene |
|---|---|
| `launch` | A portal slams down over a block on a pedestal, and the block flies out of the other one |
| `slam` | The same with a slower portal |
| `swing` | A portal on a turning arm sweeps over a cube |
| `stop` | A portal stops halfway over a cube |
| `plop` | A portal comes down over a cube completely |
| `side` | A portal slides sideways under a falling cube |
| `shape` | Flat and half-sphere openings in turns |
| `twist` | A spinning portal flings balls sideways |
| `tumble` | A portal tumbling like a coin stirs the balls around it |
| `station` | Both portals circle the room, seen from a rotating camera |
| `self` | A portal goes into its partner |
| `well` | A look down between two facing portals |
| `rope` | A closed rope running through both portals |
| `fall` | A ball falling through again and again |
| `leak` | Gravity coming out of a portal sideways |
| `wells` | A ball falls into one portal and rises out of the other |
| `wheel` | Beads trying to drive a wheel forever |
| `empty`, `pendulum`, `sprinkler`, `dominoes`, `cradle` | Scenes to play with |

## Using the solver

`examples/gravity.js` prints the gravity at a few places and lets a ball fall through a moving portal:

    node examples/gravity.js

The solver has no dependencies. `src/field.js` solves the equations for given positions, velocities and accelerations of the portals. The motion of balls, rods and ropes is written in C, in `core/`. The compiled files are included, so you only need a compiler if you change it. `src/world.js` moves the portals and adds fingers, scenes and settings. The 2D simulation needs none of this: `src/plane.js` computes its field and `src/flatland.js` moves the things.

## Theory

[THEORY.md](THEORY.md) explains the physics, how the program solves it, and what is still wrong. The simulation contains it too, under Scenes, Theory.

`pages/complex_numbers.html` shows the description of the two rings with complex numbers.

The button "Sheet" shows a flat slice of the room with the portals glued together, following Optozorax's [space bending](https://github.com/optozorax/space_bending) page. It has scenarios for gluing, a sliding portal, a spinning portal, gravity, and a walk around the edge of a portal. The scripts in `sheet/` compute its data: run `sheet/run.sh`, then `spin/run.sh` for the spinning portal.

## Limits

- Both portals have the same size, and their rings are not linked.
- For portals nearly touching each other the numbers are less accurate. `THEORY.md` lists the errors.
- Portals can't turn by themselves in 2D. [THEORY.md](THEORY.md#the-same-theory-in-the-plane) explains why.
- Our tests run in Chrome on Linux. We have not tested other systems systematically, and we have not measured the speed on phones.

## Files

| Folder | Content |
|---|---|
| `src/` | Source of the page. `python3 src/build.py` combines it into `index.html`. After a change of `THEORY.md`, run `node src/theory.js` first |
| `core/` | The fields and the motion, in C. `core/build.sh` compiles them to WebAssembly and to JavaScript |
| `check/` | Tests of the equations and of the simulation. `node check/core.js` takes about a minute, `sh check/all.sh` runs everything. `python3 check/seen.py` compares the pictures with the true shape of things at a portal. `python3 check/watch.py` uses the page with scripted fingers and looks for jumps |
| `tools/` | Measuring, drawing graphs, recording, exporting |
| `examples/` | Use of the solver in your own program |
| `sheet/`, `spin/` | Scripts that compute the data of the sheet |

## Thanks

The videos and the [Portal Explorer](https://github.com/optozorax/portal) of Optozorax started this project. Zeno Rogue showed gravity through portals as a potential with zero Laplacian. For resting portals this is the same equation as here.

The code and the texts were written together with Claude, an AI model by Anthropic.

## Licence

MIT, see `LICENSE`.
