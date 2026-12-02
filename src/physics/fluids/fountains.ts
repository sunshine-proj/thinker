import { STANDARD_GRAVITY, assertNonNegative, assertPositive } from "../core";

/**
 * Fountains fed by a water tank (Torricelli's law with pipe losses).
 *
 * The pressure in still water grows with depth, P = ρ g h, so a nozzle a height h below the tank's water surface
 * has the gauge pressure ρ g h behind it. Bernoulli from the surface (at rest, open to the air) to the nozzle exit
 * (also open to the air) gives Torricelli's law v = √(2 g h): the water leaves as fast as if it had fallen freely
 * from the surface. Narrow pipes and bends waste some of that head; with a loss coefficient K for the whole pipe,
 * ½v²(1 + K) = g h, so v = √(2 g h / (1 + K)). A jet pointing straight up then rises h / (1 + K): an ideal fountain
 * reaches the tank's own water level and no higher. A jet at angle θ is a projectile.
 *
 * Inputs SI (m, m/s, rad). Assumptions: the tank is large, so its level hardly falls while the fountains play; the
 * flow is steady; K is a fixed number for each pipe (in reality it depends a little on the flow speed); the jet
 * leaves as one stream with no air drag and no break-up into drops. Limitations: tall real fountains fall a little
 * short of these heights because of air drag and spray.
 */

/** Torricelli's speed (m/s) from a head h below the surface, with an optional pipe loss coefficient K. */
export function calculateJetSpeed(headMeters: number, lossCoefficient = 0): number {
  assertNonNegative(lossCoefficient, "lossCoefficient");
  if (!Number.isFinite(headMeters)) throw new RangeError("headMeters must be a finite number.");
  return headMeters > 0 ? Math.sqrt((2 * STANDARD_GRAVITY * headMeters) / (1 + lossCoefficient)) : 0;
}

/** How far a jet pointing straight up rises above its nozzle, m. */
export function calculateJetRise(headMeters: number, lossCoefficient = 0): number {
  return calculateJetSpeed(headMeters, lossCoefficient) ** 2 / (2 * STANDARD_GRAVITY);
}

/**
 * Horizontal distance from the nozzle at which a jet leaving at `speed` and `angleRadians` above the horizontal comes
 * down to `dropMeters` below the nozzle (negative: above it). Returns null if it never gets that low on the way
 * down (or never that high).
 */
export function calculateJetReach(speed: number, angleRadians: number, dropMeters: number): number | null {
  assertNonNegative(speed, "speed");
  const vx = speed * Math.cos(angleRadians);
  const vy = speed * Math.sin(angleRadians);
  // y(t) = vy t − g t²/2 = −drop  →  g t²/2 − vy t − drop = 0, the later root.
  const discriminant = vy ** 2 + 2 * STANDARD_GRAVITY * dropMeters;
  if (discriminant < 0 || speed === 0) return null;
  const t = (vy + Math.sqrt(discriminant)) / STANDARD_GRAVITY;
  return t > 0 ? vx * t : null;
}

/** Height of the jet above the nozzle at horizontal distance `x` (projectile path). */
export function calculateJetHeightAt(speed: number, angleRadians: number, x: number): number {
  assertPositive(speed, "speed");
  const vx = speed * Math.cos(angleRadians);
  assertPositive(vx, "horizontal speed");
  const t = x / vx;
  return speed * Math.sin(angleRadians) * t - 0.5 * STANDARD_GRAVITY * t * t;
}
