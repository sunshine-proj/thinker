import { Vector2, assertFiniteNumber, assertPositive } from "../core";
import { calculateOrbitalElements, type OrbitalElements } from "./orbits";

/**
 * Launching satellites around a planet (Satellite Juggler, ROADMAP task 195).
 *
 * A satellite released at radius r with speed v moves on a conic section around the planet (a point mass with
 * gravitational parameter μ = GM). Its energy ε = v²/2 − μ/r decides the shape: ε < 0 is a closed ellipse,
 * ε ≥ 0 escapes for ever. The circular speed is v_c = √(μ/r) and the escape speed v_esc = √(2μ/r) = √2 v_c.
 * Faster than v_c (and slower than v_esc) gives an ellipse that rises on the far side; slower gives one that dips.
 *
 * `stepSatellite` advances the motion by a fixed time step with velocity Verlet (symplectic, so the energy
 * does not drift), split into sub-steps no longer than a small fraction of the local orbital time √(r³/μ).
 * `predictLaunch` says in advance what will happen, from the orbital elements: whichever event comes first,
 * reaching the crash radius (the top of the atmosphere) or the edge of radio range.
 *
 * Units are any consistent set (the game uses stage pixels and seconds). Limitations: one point-mass planet,
 * no air drag (an orbit that misses the atmosphere lasts for ever), no pull between satellites.
 */
export interface SatelliteState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

/** Longest sub-step as a fraction of √(r³/μ) (about 1/400 of an orbit). */
const STEP_FRACTION = 0.015;

function accelerate(mu: number, x: number, y: number): [number, number] {
  const r = Math.hypot(x, y);
  const factor = -mu / (r * r * r);
  return [factor * x, factor * y];
}

/** Advances a satellite by dt under gravity alone (velocity Verlet with automatic sub-steps). */
export function stepSatellite(state: SatelliteState, mu: number, dt: number): SatelliteState {
  assertPositive(mu, "mu");
  assertPositive(dt, "dt");
  let { x, y, vx, vy } = state;
  const r = Math.hypot(x, y);
  assertPositive(r, "radius");
  const steps = Math.max(1, Math.ceil(dt / (STEP_FRACTION * Math.sqrt((r * r * r) / mu))));
  const h = dt / steps;
  let [ax, ay] = accelerate(mu, x, y);
  for (let i = 0; i < steps; i += 1) {
    vx += (h / 2) * ax;
    vy += (h / 2) * ay;
    x += h * vx;
    y += h * vy;
    [ax, ay] = accelerate(mu, x, y);
    vx += (h / 2) * ax;
    vy += (h / 2) * ay;
  }
  return { x, y, vx, vy };
}

/** Energy per unit mass, v²/2 − μ/r (conserved). */
export function calculateSatelliteEnergy(state: SatelliteState, mu: number): number {
  return (state.vx ** 2 + state.vy ** 2) / 2 - mu / Math.hypot(state.x, state.y);
}

export type LaunchFate = "orbit" | "crash" | "out-of-range" | "escape";

export interface LaunchPrediction {
  readonly fate: LaunchFate;
  readonly elements: OrbitalElements;
}

/**
 * What happens to a satellite launched from `position` with `velocity`: it settles into a lasting orbit, falls
 * into the atmosphere (`crashRadius`), leaves radio range (`rangeRadius`) while still bound, or escapes for ever.
 * When the path both dips into the atmosphere and leaves range, the first one met (going in the direction of
 * motion) decides.
 */
export function predictLaunch(mu: number, position: SatelliteState, crashRadius: number, rangeRadius: number): LaunchPrediction {
  assertPositive(mu, "mu");
  assertPositive(crashRadius, "crashRadius");
  assertPositive(rangeRadius, "rangeRadius");
  for (const value of [position.x, position.y, position.vx, position.vy]) assertFiniteNumber(value, "state");
  const r = new Vector2(position.x, position.y);
  const v = new Vector2(position.vx, position.vy);
  const elements = calculateOrbitalElements(mu, r, v);
  const goingOut = r.dot(v) > 0;
  const dips = elements.periapsis <= crashRadius;
  const leaves = !elements.bound || (elements.apoapsis ?? Infinity) >= rangeRadius;
  const far: LaunchFate = elements.bound ? "out-of-range" : "escape";
  if (dips && leaves) return { fate: goingOut ? far : "crash", elements };
  if (dips) return { fate: "crash", elements };
  if (leaves) return { fate: far, elements };
  return { fate: "orbit", elements };
}
