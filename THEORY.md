# How the portal physics works

A portal is a pair of round discs. When something goes into one disc, it comes out of the other. This note explains how gravity behaves around the discs, what happens when the discs move or spin, and how the program computes it.

## The idea

1. **Space is flat, and two discs in it are glued together.** Each point of the first disc is the same place as the matching point of the second disc.
2. **You decide how the discs move.** A disc follows a path that you choose, or your finger.
3. **Newton's laws hold in every small region,** also in a region that reaches through a disc. While the discs are at rest, a ball that goes through and returns to its starting point has the same energy as before.

Two things follow from this:

- A ball going through a disc feels nothing there. Its velocity relative to the disc is the same before and after.
- You can't get free energy from a portal in the floor and one in the ceiling.

## Gravity around discs at rest

Without a portal, the potential is $\phi = gz$ and gravity points down with strength $g$.

With a portal this no longer works. The two discs are at different heights but are glued together, so they would need two potentials at the same place. The potential has to bend until both discs agree. We solve the usual equation for gravity in empty space,

$$
\nabla^2 \phi = 0
$$

with these conditions:

- far away, $\phi = gz$
- at the discs, $\phi$ and its slope are the same on both sides
- at the rims, $\phi$ stays finite

It is the same kind of problem as finding the electric field around two metal plates, and it has one solution. The force on a ball is $-m\nabla\phi$.

For two discs above each other, 3 radii apart, gravity is about twice as strong just above the upper disc and just below the lower one. In the middle between them it is weak, at most a third of normal, and it points slightly up near each disc. A ball that falls into the lower disc comes out of the upper one at the same speed and gains nothing.

![Gravity and lines of equal potential energy around two portals](graphs/field_above.png)

## Moving discs

You know the extra forces in a rotating room: the centrifugal force and the Coriolis force. They appear because the room moves relative to an inertial frame. Moving discs cause the same thing. Close to a moving disc the inertial frames are carried along, far away they are at rest in the room. In between, they change smoothly from place to place.

We describe this with a velocity field $A(x,t)$, the velocity of our coordinates relative to the local inertial frame. In a room rotating at $\Omega$ this would be $A = \Omega \times x$. A ball with velocity $v$ then moves at $v + A$ relative to the local inertial frame, and its Lagrangian is

$$
L = m \left( \frac{1}{2} |v + A|^2 - \phi \right)
$$

From this we get the acceleration of the ball. Its mass drops out:

$$
a = g + 2 v \times \omega
$$

$$
\omega = \frac{1}{2} \nabla \times A
$$

$$
g = -\nabla \left( \phi - \frac{1}{2} A^2 \right) - \frac{\partial A}{\partial t}
$$

The second term of the first line is the Coriolis force. The $A^2$ term is the centrifugal force. The last term pulls things along when a disc speeds up or brakes.

### Equations for the fields

In empty space $A$ and $\phi$ satisfy

$$
\nabla \cdot A = 0
$$

$$
\nabla^2 A = 0
$$

$$
\nabla^2 \phi = \sum_{ij} S_{ij}^2
$$

where $S_{ij} = \frac{1}{2} (\partial_i A_j + \partial_j A_i)$. These are Newton's equations for gravity in empty space, written so that they hold in any moving frame. (They are known as the Newton-Cartan equations.)

We use coordinates that move with the midpoint between the two centres. If the midpoint accelerates at $a_0$, the gravity $G$ of the room becomes $G - a_0$, as in an accelerating car. Far away we have $A = 0$ and $\phi = -(G - a_0) \cdot x$.

### Conditions at the discs

Take a point of disc 1 and the same point of disc 2. Let $u_1$ and $u_2$ be the velocities of the discs at these points, with their spin included, and let $R$ be the rotation from disc 1 to disc 2. The fields on both sides have to fit together:

$$
A_2 + u_2 = R (A_1 + u_1)
$$

$$
\phi_2 = \phi_1
$$

The slopes have to fit in the same way. For the ball this means

$$
v_2 - u_2 = R (v_1 - u_1)
$$

which says that its velocity relative to the disc stays the same.

At the rims the fields may be singular, but only weakly. At a small distance $r$ from the rim, $A$ grows at most like $1 / \sqrt{r}$, and $\phi - \frac{1}{2} |A + u|^2$ stays finite. The second expression is the potential energy per mass of a ball that moves along with the disc.

### Flow through the portal

$A$ can also flow in a circle, into one disc, out of the other and back through the room. The equations above allow any amount of this, so the definition of the portal includes its value. $A$ is the sum of a part from drifting discs and a part from turning discs, and each part has its own rule:

- **Drifting.** Take a closed loop that goes into one disc at its centre, comes out of the other at its centre and returns through the room. Along this loop $\oint A \cdot dl = 0$.
- **Turning.** The net flow of $A$ out of each disc is zero.

With the first rule, discs that move at constant velocity without turning exert no force. A ball flies straight, goes through, and flies straight again. Its velocity relative to the disc stays the same, so its speed in the room changes. The energy comes from whoever moves the discs.

## What you see

**A disc falls onto a resting cube.** The cube comes out of the other disc at the speed of the falling one (scene `plop`).

**A disc brakes.** The opening belongs to the braking disc and to the disc at rest, and the forces on both sides have to agree. If both discs are at the same height, each gets half: in the opening of the braking disc things are pulled along with half of its acceleration, in the opening of the other disc they are pushed back with the other half. If the disc stops exactly halfway over a cube, the cube comes out at 50% of its speed (scene `stop`). At other heights of the resting disc the shares are different. The [README](https://github.com/CRG2K/moving-portals#a-portal-stops-halfway-over-a-cube) has the numbers.

**One disc is at rest and the other spins.** Close to the spinning disc space turns with it, at half its speed. Close to the disc at rest space turns the other way, also at half the speed. The two fit together in the opening. The turning gets weaker with the distance, to 9% of the spin at 1 radius from the centre along the axis and 2% at 2 radii. A ball flying into the disc at rest circles against the spin before it gets there, and with the spin when it comes out of the other disc (scene `twist`).

**A disc tumbles like a coin.** It stirs the space around it, and balls nearby start to move without being touched. In the scene `tumble` the disc turns at 3 radians per second. After one second the balls around it move at 0.4 to 1.7 radii per second.

## How the program solves this

**Fields.** We write the fields as a sum of functions that solve $\nabla^2 f = 0$ around a disc (oblate spheroidal harmonics). Then we choose the coefficients so that both sides of the discs match at a set of sample points. This is a small linear system, solved again every time the discs move. When the rims come close to each other, we use more functions.

**Motion.** We compute the fields at the start and at the end of each step, and take the mean of both in the middle. The balls move through them with a Runge-Kutta method and 60 steps per second. Cubes, ropes and dolls are made of small balls connected by rods. We solve rods, contacts and friction one after the other and repeat this until they agree. The rods act before and after the balls move, so a cube flying freely keeps its spin. Cubes and dominoes slide on the walls and on each other with a friction coefficient of 0.5.

This part is written in C and compiled to WebAssembly. If a browser refuses WebAssembly, the page uses the same code translated to JavaScript, which is about 2.5 times slower.

**Drawing.** The picture is ray traced. A ray that hits one disc continues from the other.

## Tests

Run `node check/core.js` and `node check/equations.js 8` for the numbers in this table. Lengths are in radii of the discs, speeds are around 1 to 3.

| Test | Error |
|---|---|
| Fields compared with two other programs, written separately with other methods | 0.0002, at the highest accuracy 0.000003 |
| Equations for $A$ and $\phi$, checked with small differences | 0.0002 |
| Conditions at the discs | 0.0006 |
| Gravity near discs at rest, compared with averages over 100,000 random walks | below 1.5 times the statistical error |
| Path near moving, turning discs, compared with an independent calculation in much smaller steps | 0.00008 |
| Straight path of a ball through discs that move without turning | 0.000002 |
| The same for a turning cube | 0.00002 |
| Corners of a cube turning freely at 4 radians per second, after 1.3 seconds | 0.001 |
| Energy of a ball after falling through discs at rest for a minute | 0.04% |
| Path after swapping the discs, or with the same speed added to everything | below 0.00000000001 |
| Path after turning the room | 0.00000004 |
| Path played backwards | 0.000006, worst case 0.00008 |

`check/watch.py` opens the page in a browser, drags and throws things with scripted fingers, and lists everything that jumps from one frame to the next.

## Known problems

- The fields grow without limit towards a rim. When a ball grazes a rim, its path afterwards can be off by a few hundredths of a radius.
- If the rims are 0.1 radii apart, the acceleration of a ball is off by about 0.1% in most places and by about 1% closer than 0.3 radii to a rim, in a few places by several percent.
- The rods of the pendulum stretch by up to 1%.
- Both discs have the same size, and their rims can't be linked.
