import { assertFiniteNumber, assertNonNegative, assertPositive } from "../core/numeric";

/**
 * Ships and shells moving in a plane under the gravity of several large bodies (ROADMAP task 268).
 *
 * Gravity is Newtonian: every body pulls with a = μ / r² towards its centre, where μ = G M (m³/s²), and the pulls
 * add. Planets stand still and moons follow circular Kepler orbits around them (ω = √(μ_parent / R³)); ships and
 * shells are far too light to move either, which is the same restricted approximation used for real spacecraft.
 * Motion uses velocity Verlet (kick-drift-kick), the scheme of `nBody.ts`; the tests compare the two.
 *
 * A thruster burn is impulsive: Δv = v_e ln(m₀ / m₁) (the rocket equation). Firing a shell conserves momentum: the
 * shell leaves at the muzzle speed relative to the ship, and ship and shell share the change in proportion to mass.
 *
 * Limitations: two dimensions, point ships, spherical bodies, no drag, no relativity, instant burns and shots, and
 * no pull of ships or shells on each other. Games use miniature bodies (small radius, small μ) so that orbits take
 * seconds; the equations are unchanged.
 */
export interface Mover {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

export interface Attractor {
  readonly x: number;
  readonly y: number;
  /** Gravitational parameter G M, m³/s². */
  readonly mu: number;
  readonly radius: number;
  /** A moon: circles body number `parent` at `distance`, starting at `phase` radians. */
  readonly orbit?: { readonly parent: number; readonly distance: number; readonly phase: number };
}

/** Where every body is at time t. */
export function bodiesAt(bodies: readonly Attractor[], time: number): readonly Attractor[] {
  assertFiniteNumber(time, "time");
  return bodies.map((body) => {
    if (!body.orbit) return body;
    const parent = bodies[body.orbit.parent]!;
    const angle = body.orbit.phase + Math.sqrt(parent.mu / body.orbit.distance ** 3) * time;
    return { ...body, x: parent.x + body.orbit.distance * Math.cos(angle), y: parent.y + body.orbit.distance * Math.sin(angle) };
  });
}

/** Total gravitational acceleration at a point from bodies already placed with `bodiesAt`. */
export function gravityAt(x: number, y: number, placed: readonly Attractor[]): { readonly ax: number; readonly ay: number } {
  let ax = 0;
  let ay = 0;
  for (const body of placed) {
    const dx = body.x - x;
    const dy = body.y - y;
    // Inside a body the pull is not defined here; callers treat that as a crash first.
    const r = Math.max(Math.hypot(dx, dy), body.radius * 0.5);
    const k = body.mu / (r * r * r);
    ax += dx * k;
    ay += dy * k;
  }
  return { ax, ay };
}

/** One velocity-Verlet step from time t to t + dt. */
export function stepMover(mover: Mover, bodies: readonly Attractor[], time: number, dt: number): Mover {
  assertPositive(dt, "dt");
  const a = gravityAt(mover.x, mover.y, bodiesAt(bodies, time));
  const hx = mover.vx + (a.ax * dt) / 2;
  const hy = mover.vy + (a.ay * dt) / 2;
  const x = mover.x + hx * dt;
  const y = mover.y + hy * dt;
  const b = gravityAt(x, y, bodiesAt(bodies, time + dt));
  return { x, y, vx: hx + (b.ax * dt) / 2, vy: hy + (b.ay * dt) / 2 };
}

/** The body a point is inside, or -1. */
export const bodyHit = (x: number, y: number, placed: readonly Attractor[]): number => placed.findIndex((body) => Math.hypot(x - body.x, y - body.y) <= body.radius);

/** Speed of a circular orbit of radius r: √(μ / r). */
export function circularSpeed(mu: number, r: number): number {
  assertPositive(mu, "mu");
  assertPositive(r, "r");
  return Math.sqrt(mu / r);
}

/** Energy per kilogram around fixed bodies: ½v² − Σ μ / r. */
export function specificEnergy(mover: Mover, placed: readonly Attractor[]): number {
  return placed.reduce((sum, body) => sum - body.mu / Math.hypot(mover.x - body.x, mover.y - body.y), 0.5 * (mover.vx ** 2 + mover.vy ** 2));
}

/** An impulsive burn of `propellant` kilograms along `heading` (radians). */
export function burn(mover: Mover, mass: number, propellant: number, exhaustSpeed: number, heading: number): Mover {
  assertPositive(mass, "mass");
  assertPositive(exhaustSpeed, "exhaustSpeed");
  assertNonNegative(propellant, "propellant");
  if (propellant >= mass) throw new RangeError("A burn cannot use the whole mass of the ship.");
  const dv = exhaustSpeed * Math.log(mass / (mass - propellant));
  return { ...mover, vx: mover.vx + dv * Math.cos(heading), vy: mover.vy + dv * Math.sin(heading) };
}

/**
 * Firing a shell. `mass` is the ship's mass including the shell, `muzzle` the speed of the shell relative to the
 * ship afterwards.
 */
export function recoil(ship: Mover, mass: number, shellMass: number, muzzle: number, heading: number): { readonly ship: Mover; readonly shell: Mover } {
  assertPositive(shellMass, "shellMass");
  assertNonNegative(muzzle, "muzzle");
  if (shellMass >= mass) throw new RangeError("A shell must be lighter than the ship that carries it.");
  const dx = Math.cos(heading) * muzzle;
  const dy = Math.sin(heading) * muzzle;
  const back = shellMass / mass;
  const forward = 1 - back;
  return {
    ship: { ...ship, vx: ship.vx - dx * back, vy: ship.vy - dy * back },
    shell: { x: ship.x, y: ship.y, vx: ship.vx + dx * forward, vy: ship.vy + dy * forward },
  };
}
