import { assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * Flying a rocket near a non-spinning black hole (Black Hole Courier, ROADMAP task 198).
 *
 * Motion. Newton's gravity cannot describe orbits close to a black hole, so the motion uses the pseudo-Newtonian
 * potential of Paczyński and Wiita (1980), Φ = −GM / (r − r_s), with r_s = 2GM/c² the Schwarzschild radius
 * (the event horizon). It gives the acceleration a = −GM / (r − r_s)² towards the hole, which reproduces two key
 * facts of general relativity exactly: the innermost stable circular orbit at 3 r_s and the marginally bound
 * orbit at 2 r_s. Inside r_s nothing can come back.
 *
 * Clocks. A clock held still at radius r ticks at √(1 − r_s/r) of the rate of a clock far away (Schwarzschild).
 * A moving clock is slowed again by √(1 − v²/c²). The ship's clock rate is taken as the product of the two.
 *
 * Units: any consistent set with GM = r_s c² / 2 (the game uses stage pixels and seconds). Limitations: the
 * potential is an approximation (orbit shapes and speeds near the hole are close to, not equal to, the real ones;
 * the speed v is the pseudo-Newtonian speed, capped at 0.99 c in the clock rate), no light bending, no tidal
 * stretching, no spin. The game's rocket thrust is far beyond any real rocket.
 */

export interface HoleSpec {
  /** Schwarzschild radius (event horizon). */
  readonly rs: number;
  /** Speed of light in the same units. */
  readonly c: number;
}

export interface ShipState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** Proper time on the ship's clock. */
  readonly tau: number;
}

export const gravitationalParameterOf = (hole: HoleSpec): number => (hole.rs * hole.c * hole.c) / 2;

/** Pull of the hole (pseudo-Newtonian), as acceleration magnitude at radius r > r_s. */
export function calculateHolePull(hole: HoleSpec, r: number): number {
  assertPositive(r - hole.rs, "distance outside the horizon");
  return gravitationalParameterOf(hole) / (r - hole.rs) ** 2;
}

/** Speed of a circular orbit at radius r (pseudo-Newtonian): v² = GM r / (r − r_s)². */
export function calculateHoleCircularSpeed(hole: HoleSpec, r: number): number {
  assertPositive(r - hole.rs, "distance outside the horizon");
  return Math.sqrt((gravitationalParameterOf(hole) * r) / (r - hole.rs) ** 2);
}

/** Energy per unit mass of a circular orbit, v²/2 + Φ: zero at 2 r_s (marginally bound). */
export function calculateHoleCircularEnergy(hole: HoleSpec, r: number): number {
  return calculateHoleCircularSpeed(hole, r) ** 2 / 2 - gravitationalParameterOf(hole) / (r - hole.rs);
}

/** Angular momentum per unit mass of a circular orbit; its minimum is at the innermost stable orbit, 3 r_s. */
export const calculateHoleCircularAngularMomentum = (hole: HoleSpec, r: number): number => r * calculateHoleCircularSpeed(hole, r);

/** Escape speed from radius r in the pseudo-Newtonian potential: √(2GM / (r − r_s)). */
export function calculateHoleEscapeSpeed(hole: HoleSpec, r: number): number {
  assertPositive(r - hole.rs, "distance outside the horizon");
  return Math.sqrt((2 * gravitationalParameterOf(hole)) / (r - hole.rs));
}

/** Escape speed in general relativity, measured by someone held still at r: c √(r_s / r), equal to c at the horizon. */
export function calculateRelativisticEscapeSpeed(hole: HoleSpec, r: number): number {
  assertPositive(r, "r");
  return hole.c * Math.sqrt(Math.min(1, hole.rs / r));
}

/** Rate of a clock at radius r moving at speed v, relative to a far-away clock (0 at or inside the horizon). */
export function calculateShipClockRate(hole: HoleSpec, r: number, speed: number): number {
  assertNonNegative(r, "r");
  assertNonNegative(speed, "speed");
  if (r <= hole.rs) return 0;
  const beta = Math.min(0.99, speed / hole.c);
  return Math.sqrt(1 - hole.rs / r) * Math.sqrt(1 - beta * beta);
}

export interface FlightStep {
  readonly ship: ShipState;
  /** True if the ship crossed the event horizon during the step. */
  readonly fellIn: boolean;
}

type Vec = readonly [number, number, number, number];

/**
 * Advances the ship by dt (far-away time) with gravity plus a constant thrust acceleration (ax, ay), using
 * fourth-order Runge–Kutta with sub-steps that shrink near the hole. The ship's clock advances by the clock rate.
 */
export function stepShip(hole: HoleSpec, ship: ShipState, thrust: { readonly ax: number; readonly ay: number }, dt: number): FlightStep {
  assertPositive(dt, "dt");
  assertFiniteNumber(thrust.ax, "thrust.ax");
  assertFiniteNumber(thrust.ay, "thrust.ay");
  const gm = gravitationalParameterOf(hole);
  const derivative = ([x, y, vx, vy]: Vec): Vec => {
    const r = Math.hypot(x, y);
    const pull = -gm / (Math.max(r - hole.rs, 1e-9 * hole.rs) ** 2 * r);
    return [vx, vy, pull * x + thrust.ax, pull * y + thrust.ay];
  };
  const add = (a: Vec, b: Vec, scale: number): Vec => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale, a[3] + b[3] * scale];
  let state: Vec = [ship.x, ship.y, ship.vx, ship.vy];
  let tau = ship.tau;
  let left = dt;
  while (left > 0) {
    const r = Math.hypot(state[0], state[1]);
    // Within a thousandth of r_s the fall is beyond saving (and the speed diverges in this potential).
    if (r <= hole.rs * 1.001) return { ship: { x: state[0], y: state[1], vx: state[2], vy: state[3], tau }, fellIn: true };
    const gap = r - hole.rs;
    const speed = Math.max(Math.hypot(state[2], state[3]), Math.sqrt(gm / gap));
    const h = Math.min(left, (0.02 * gap) / speed);
    const k1 = derivative(state);
    const k2 = derivative(add(state, k1, h / 2));
    const k3 = derivative(add(state, k2, h / 2));
    const k4 = derivative(add(state, k3, h));
    const next = state.map((value, i) => value + (h / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!)) as unknown as Vec;
    const midR = Math.hypot((state[0] + next[0]) / 2, (state[1] + next[1]) / 2);
    const midV = Math.hypot((state[2] + next[2]) / 2, (state[3] + next[3]) / 2);
    tau += h * calculateShipClockRate(hole, midR, midV);
    state = next;
    left -= h;
  }
  const fellIn = Math.hypot(state[0], state[1]) <= hole.rs * 1.001;
  return { ship: { x: state[0], y: state[1], vx: state[2], vy: state[3], tau }, fellIn };
}

/** Energy per unit mass in the pseudo-Newtonian potential (conserved without thrust). */
export function calculateShipEnergy(hole: HoleSpec, ship: ShipState): number {
  const r = Math.hypot(ship.x, ship.y);
  return (ship.vx ** 2 + ship.vy ** 2) / 2 - gravitationalParameterOf(hole) / (r - hole.rs);
}
