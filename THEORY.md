# The physics of the portals

The simulation contains two portals, an orange one and a blue one. Each portal is a round disc, and we call the edge of the disc its rim. Whatever goes into one disc comes out of the other. This text explains how gravity behaves near the discs, what happens when they move or spin, and how the program computes all of this.

## Assumptions

1. **Space is flat, and the two discs are glued together.** Every point of one disc is the same place as the matching point of the other disc.
2. **You decide how the discs move.** A disc follows your finger or a motion that you have chosen.
3. **Newton's laws hold in every small region of space,** including regions that extend through a disc. While the discs are at rest, energy is conserved too: a ball that goes through them and returns to its starting point has the same energy as before.

It follows that a ball feels no push when it goes through a disc, and that its velocity relative to the disc stays the same. It also follows that you can't get free energy by putting one portal in the floor and the other in the ceiling.

## Gravity near discs at rest

Without portals, a ball of mass $m$ at the height $z$ has the potential energy $mgz$. We divide it by the mass and work with the potential $\phi = gz$. Gravity then points down with the strength $g$ everywhere.

With portals, $\phi = gz$ leads to a contradiction. If one disc is higher than the other, it gets a higher potential, although both discs are the same place. A ball falling from the upper disc into the lower one would gain energy on every round. The potential therefore has to differ from $gz$ near the discs, so that it has the same value on both.

To find this potential, we solve the usual equation for gravity in empty space,

$$
\nabla^2 \phi = 0
$$

with these conditions:

- Far away from the discs, $\phi = gz$.
- On a path that goes into one disc and out of the other, $\phi$ and its slope change without a jump.
- At the rims, $\phi$ stays finite.

Exactly one potential satisfies all of these conditions, and the force on a ball follows from it as $-m\nabla\phi$. The electric field around two metal plates is computed in a similar way.

The picture shows the result for two discs, one about 3 radii above the other. Gravity is about twice as strong as normal just above the upper disc and just below the lower one. Between the discs it is weak. Halfway between them it has about a quarter of its normal strength. Close to the discs, on the sides that face each other, it even points up, with about a third of its normal strength at the centres of the discs. A ball falling through the discs again and again therefore speeds up on one part of the way and slows down on another, and it doesn't get faster from round to round.

![Gravity and lines of equal potential energy around two portals](graphs/field_above.png)

## Moving discs

When the discs move, additional forces appear. They are similar to the centrifugal force and the Coriolis force in a rotating room. Those forces appear because the room rotates relative to an inertial frame, a frame in which a ball flies straight at constant speed as long as no force acts on it.

In a room with moving discs, the inertial frame differs from place to place. To see why, imagine a room without gravity in which one disc moves and the other is at rest. Far from the discs, a ball at rest in the room stays at rest, because no force acts on it. Suppose that this were also true right next to both discs. A ball floating in the opening would then be at rest relative to one disc and moving relative to the other. But the two discs are the same place, so the ball can only have one velocity relative to them. The inertial frame near at least one of the discs must therefore move through the room. Between the discs and the distant parts of the room, its velocity changes gradually. When we say below that space moves or turns, we mean this motion of the inertial frames.

We describe this with a velocity field $A(x,t)$. It gives the velocity of our coordinates relative to the local inertial frame, which is the inertial frame at the place $x$. In a room rotating with the angular velocity $\Omega$, for example, we would have $A = \Omega \times x$. A ball with the velocity $v$ in our coordinates moves at $v + A$ relative to the local inertial frame. We use this velocity for the kinetic energy and get the Lagrangian

$$
L = m \left( \frac{1}{2} |v + A|^2 - \phi \right)
$$

The acceleration $a$ of the ball follows from it. The mass cancels, and we get

$$
a = g + 2 v \times \omega
$$

with

$$
\omega = \frac{1}{2} \nabla \times A
$$

$$
g = -\nabla \left( \phi - \frac{1}{2} A^2 \right) - \frac{\partial A}{\partial t}
$$

From here on, $g$ stands for this vector. The term $2 v \times \omega$ is the Coriolis acceleration, and the term with $A^2$ contains the centrifugal acceleration. The term $\partial A / \partial t$ pulls things along when a disc speeds up or brakes.

### Equations for the fields

To use this formula, we need to know $A$ and $\phi$ everywhere. In empty space they satisfy

$$
\nabla \cdot A = 0
$$

$$
\nabla^2 A = 0
$$

$$
\nabla^2 \phi = \sum_{ij} S_{ij}^2
$$

where $S_{ij} = \frac{1}{2} (\partial_i A_j + \partial_j A_i)$. These are Newton's equations for gravity in empty space, written in a form that is valid in every moving frame. They are known as the Newton-Cartan equations.

Our coordinates move with the midpoint between the centres of the two discs. Let $G$ be the gravity of the room and $a_0$ the acceleration of the midpoint. In our coordinates, a ball far away from the discs then accelerates at $G - a_0$, just as things in an accelerating car seem to be pulled backwards. Far away we therefore set $A = 0$ and $\phi = -(G - a_0) \cdot x$.

### Conditions at the discs

Next we need to connect the fields on the two sides of the opening. Take a point of disc 1 and the matching point of disc 2. Let $u_1$ and $u_2$ be the velocities of the discs at these points in our coordinates, including their spin, and let $R$ be the rotation that turns directions at disc 1 into the matching directions at disc 2.

The disc moves at $A + u$ relative to the local inertial frame. As we saw above, this velocity must be the same for both discs, apart from the rotation $R$. The potential must be the same as well:

$$
A_2 + u_2 = R (A_1 + u_1)
$$

$$
\phi_2 = \phi_1
$$

The slopes of the fields have to match as well, so that Newton's laws also hold in a region that extends through a disc.

When a ball goes through, its velocity relative to the local inertial frame stays the same apart from the rotation $R$. Because of the first condition, its velocity relative to the disc then stays the same too. If the ball arrives at disc 1 with the velocity $v_1$ and leaves disc 2 with the velocity $v_2$, we have

$$
v_2 - u_2 = R (v_1 - u_1)
$$

At the rims the fields may become infinite, but only slowly. At a small distance $r$ from the rim, $A$ grows at most like $1 / \sqrt{r}$. The quantity $\phi - \frac{1}{2} |A + u|^2$ stays finite. It is the potential energy per mass of a ball that moves along with the disc.

### Flow through the discs

The equations and conditions above still leave one thing open. We can add a flow to $A$ that goes into one disc, out of the other and back through the room, and they remain satisfied however strong this flow is. We therefore have to choose its strength, and this choice is part of our definition of a portal. We split $A$ into a part that comes from the movement of the centres of the discs and a part that comes from their rotation, and choose the flow in each part separately:

- **Movement of the centres.** Take a closed loop that enters one disc at its centre, leaves the other disc at its centre and returns through the room. Along this loop, $\oint A \cdot dl = 0$.
- **Rotation.** The net flow of $A$ out of each disc is zero.

Because of the first rule, no additional forces appear while the discs move at constant velocity without turning. In a room without gravity, a ball flies straight towards such a disc, goes through and flies straight on from the other one. Its velocity relative to the disc stays the same. If the two discs move at different velocities, its speed in the room can therefore change. The ball then gains energy from whoever moves the discs, or loses energy to them.

## Examples

**A disc moves down over a cube at rest.** Relative to the disc, the cube moves up through the opening, and this relative velocity stays the same. The cube therefore leaves the other disc, which is at rest, at the speed of the moving disc (scene `plop`).

**A disc brakes.** In the opening, the braking disc and the disc at rest are the same place, so a ball floating there must have the same acceleration relative to both of them. If both discs are at the same height, things in the opening of the braking disc are pulled along with half of its acceleration. Things that are just coming out of the disc at rest are slowed down equally strongly. If the disc stops exactly halfway over a cube, the cube comes out at 50% of the speed that the disc had (scene `stop`). If the disc at rest is higher or lower, the push at one disc is stronger than at the other, and the cube comes out at a different speed. The [README](https://github.com/CRG2K/moving-portals#a-portal-stops-halfway-over-a-cube) lists the measured speeds.

**One disc is at rest and the other spins.** Space close to the spinning disc turns with it at half its speed. Space close to the disc at rest turns the opposite way, also at half the speed. Relative to each disc, space then turns at the same speed in the same direction, as the conditions at the discs require. The turning becomes weaker with distance. If the discs are far apart, space on the axis of a disc turns at 9% of the spin at a distance of 1 radius from its centre, and at 2% at a distance of 2 radii. A ball flying into the disc at rest starts to circle against the spin before it gets there. After it has come out of the spinning disc, it circles with the spin (scene `twist`).

**A disc tumbles like a coin.** It stirs the space around it, so balls nearby start to move although nothing touches them. In the scene `tumble` the disc turns at 3 radians per second. After one second, the balls around it move at 0.4 to 1.7 radii per second.

## Computation

**Fields.** We write the fields as sums of functions that solve $\nabla^2 f = 0$ around a disc, the oblate spheroidal harmonics. We then choose the coefficients so that the fields on both sides of the discs match at a set of sample points. This gives a small system of linear equations, which we solve again whenever the discs have moved. When the rims come close to each other, we use more functions.

**Motion.** The simulation makes 60 steps per second. We compute the fields at the start and at the end of each step and take the mean of the two as the fields halfway through the step. With these fields, we move the balls by a Runge-Kutta method. Cubes, ropes and dolls consist of small balls connected by rods. We correct the rods, contacts and friction one after the other. Each correction disturbs the others a little, so we go through all of them many times in every step. We apply the forces of the rods both before and after the balls move, so that a cube flying freely keeps its spin. Cubes and dominoes slide on the walls and on each other with a friction coefficient of 0.5.

The code for the fields and the motion is written in C and compiled to WebAssembly. If a browser refuses WebAssembly, the page runs the same code translated to JavaScript, which is about 2.5 times slower.

**Drawing.** We draw the picture with ray tracing. When a ray hits one disc, we continue it from the other.

## The same theory in the plane

The 2D view of the page drops one dimension. A portal is then an opening between two end points, and the equations and conditions are the same as above.

If the portals do not turn, $A$ is the gradient of a potential, and a body feels only an acceleration that does not depend on its velocity. We can write the fields with a single function. Let $w$ be the place in the axes of a portal, as a complex number with the end points at $\pm 1$, and let $\zeta = w - \sqrt{w^2 - 1}$. The functions $\log|\zeta|$ and the real and imaginary parts of $\zeta^n$ satisfy the equations everywhere except at the end points. We add them up for both portals and choose their 21 coefficients so that the conditions hold at 18 points of the opening. The opening can be straight or bulge up to a half circle. We solve for each shape separately, and the accelerations agree to about 6 digits.

With these equations, portals that turn relative to each other have no solution in the plane. There, the equation for $A$ says that $\operatorname{curl} A$ is the same everywhere. But on the way through the opening it has to change by twice the difference between the turning rates. In three dimensions $\operatorname{curl} A$ can change from place to place, so the problem does not come up.

A weaker equation has a solution in the plane too. We could ask only for $\nabla^2 \omega = 0$, as in a slowly flowing viscous liquid, and $\omega$ could then change from place to place. The equation for $g$ would contain the velocity $A$ itself, however, and not only $\omega$. An observer could then measure how fast he moves relative to empty space, as if a liquid filled it. We keep the equations for empty space, so turning portals are only in the 3D scenes.

## Tests

To get the numbers in this table, run `node check/core.js` and `node check/equations.js 8`. Lengths are measured in radii of the discs, and typical speeds are 1 to 3 radii per second.

| Test | Error |
|---|---|
| Fields, compared with two separately written programs that use other methods | 0.0002 with the fewest functions, 0.000003 with the most |
| Equations for $A$ and $\phi$, with slopes computed from nearby points | 0.0002 |
| Conditions for $A$ and $\phi$ at the discs | 0.0006 |
| Potential near discs at rest, compared with averages over 100,000 random walks | below 1.5 times the statistical error |
| Path of a ball near moving and turning discs, compared with a second program that takes 4 times smaller steps | 0.00008 |
| Path of a ball through discs that move at constant velocity without turning, compared with a straight line | 0.000002 |
| The same comparison for a turning cube | 0.00002 |
| Corners of a cube that turns freely at 4 radians per second, after 1.3 seconds | 0.001 |
| Energy of a ball that falls through discs at rest for a minute, relative to its largest kinetic energy | 0.04% |
| Path of a ball after we swap the discs, or add the same velocity to everything | below 0.00000000001 |
| Path of a ball after we turn the whole room | 0.00000004 |
| Path of a ball played backwards | typically 0.000006, at worst 0.00008 |

`check/watch.py` opens the page in a browser, drags and throws things with scripted fingers and lists everything that jumps from one frame to the next.

## Known problems

- The fields become infinite at the rims. After a ball has grazed a rim, its path can be off by a few hundredths of a radius.
- When the rims are 0.1 radii apart, the acceleration of a ball is off by about 0.1% in most places. Closer than 0.3 radii to a rim it is off by about 1%, in a few places by several percent.
- The rods of the pendulum stretch by up to 1%.
- In the 2D scenes `fast`, `slow` and `cut`, the place of a block depends slightly on the shape of the opening after a hard landing or a cut, because small errors grow there. The difference reaches 22% of half the width of the opening.
- Both discs have the same size, and their rims can't be linked like two links of a chain.
