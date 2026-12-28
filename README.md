# Moving portals

This is a 3D simulation of a pair of portals in an ordinary room. You decide how the portals move: they slide, spin, tumble, stop, or follow your finger. The simulation computes the gravity bent by the portals, the pull of a portal speeding up or braking, and the motion of cubes, balls and ropes going through.

**[Try it in the browser](https://claude.ai/artifact/4etKwv61nTDrUfJoszJwRt).** You can also download `index.html` and open it. It is a single file and works offline, on a phone too.

![A portal stops while three cubes go through. They come out at 81%, 50% and 22% of its speed.](clips/stopped_halfway.gif)

## Results

### A portal stops halfway over a cube

The orange portal comes down over resting cubes at constant speed and stops. Afterwards we compare the speed of each cube with the speed of the portal.

| Place of the cube when the portal stops | Speed of the cube |
|---|---|
| already 0.45 radii through | 81% |
| exactly halfway | 50% |
| still 0.45 radii below | 22% |

If the portal continues until the cube is far behind it, the cube comes out at the full speed.

We measured these values with the other portal resting at the height where the first one stops. If we put the other portal one radius higher, the cube in the middle gets 30%. One radius lower it gets 73%.

![Speed of the ball for different stopping places and heights of the other portal](graphs/stop.png)

A braking portal pulls on everything nearby, because the two sides of its opening have to agree on the forces. The pull slows down cubes on both sides. Its strength depends on the height difference between the portals, as it does for gravity.

### A flat opening and a half-sphere

Only the ring matters. A flat disc or a half-sphere on the same ring must give the same motion. The simulation does not assume this. It joins the fields of both sides on the chosen surface, and things cross there. We ran 20 scenes for 5 seconds with a flat opening and with a half-sphere to either side. In 19 of them all things stay within 1.1% of the radius of the ring of each other. In "tumble" the difference reaches 24% of the radius, because small errors of the time step grow there.

### A ball falling from one portal into the other

With gravity passing through the portals the ball keeps its energy and returns to the same speed on every lap. If we use the same gravity everywhere, as the games do, the ball gets faster on every lap.

![Speed of the ball over 20 seconds, with both kinds of gravity](graphs/fall.png)

### Gravity around the portals

Between two portals placed one above the other gravity is weak, and close to them it points back. Above the upper portal and below the lower one it is about twice as strong.

![Gravity and lines of equal potential energy around the portals](graphs/field_above.png)

## Moving the portals

Drag a portal by its ring to move it. Close to a wall or the floor it turns flat and sticks to it. Double-tap the ring to open the settings of the portal. There you choose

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

- **Clips.** `clips/` contains samples with 1280x720 pixels. To record a scene in another format, run for example

      python3 tools/record.py shape shape.mp4 --seconds 10 --width 3840 --height 2160

  The script draws frame by frame, so the video is smooth on a slow computer too. `sh tools/clips.sh` records all clips again.
- **Graphs.** `graphs/` contains every graph as SVG and as PNG with 1920x1080 pixels. The numbers are in `data/`. After a change, run `node tools/measure.js` and `python3 tools/plots.py`.
- **Your own renderer.** To draw a scene with other software, write the positions of the portals and cubes for each frame to a file:

      node tools/export.js stop 5 60 > stop.json

  A portal has a centre `c` and a 3x3 matrix `Q` with its axes in the columns. A point with the coordinates (a, b, c) along these axes at one portal is the same place as the point with these coordinates at the other portal.
- **Screen recording.** Add the name of a scene to the address, for example `index.html#shape`. `#sheet-spin` opens the sheet with the spinning portal. `H` hides the buttons, `G` switches the arrows, `Space` stops the time, `,` and `.` go back and forth step by step.

The 2D scenes are `fast`, `slow`, `cut`, `half`, `endless`, `beside`, `wall` and `free`. `node check/plane.js` tests the 2D field.

`node tools/export.js` lists the 3D scenes:

| Name | Scene |
|---|---|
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

The solver has no dependencies. `src/field.js` solves the equations for given positions, velocities and accelerations of the portals. The motion of balls, rods and ropes is written in C, in `core/`. The compiled files are included, so you only need a compiler if you change it. `src/world.js` moves the portals and adds fingers, scenes and settings.

## Theory

[THEORY.md](THEORY.md) explains the physics, how the program solves it, and what is still wrong. The simulation contains it too, under Scenes, Theory.

`pages/complex_numbers.html` shows the description of the two rings with complex numbers.

The button "Sheet" shows a flat slice of the room with the portals glued together, following Optozorax's [space bending](https://github.com/optozorax/space_bending) page. It has scenarios for gluing, a sliding portal, a spinning portal, gravity, and a walk around the edge of a portal. The scripts in `sheet/` compute its data: run `sheet/run.sh`, then `spin/run.sh` for the spinning portal.

## Limits

- Both portals have the same size, and their rings are not linked.
- For portals nearly touching each other the numbers are less accurate. `THEORY.md` lists the errors.
- We have not measured the speed on phones.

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
