import { STANDARD_GRAVITY, assertPositive } from "../core";

/**
 * A pendulum wave: a row of pendulums whose lengths are chosen so that, in one show of Γ seconds, each makes a
 * whole number of swings. A pendulum's period depends only on its length, T = 2π√(L/g) (for small swings), so
 * the pendulum that makes n swings in Γ needs L = g (Γ / 2πn)². When neighbours differ by one swing, they drift
 * apart and back together: at Γ/2 they form two rows (a zigzag), at Γ/4 a snake, and at Γ they all line up again.
 *
 * Limitations: the lengths come from the small-angle period. Real swings of a few degrees take very slightly
 * longer (the game simulates the full pendulum, see stepPendulum), and there is no air drag.
 */

/** String length (m) for `swings` full swings in `showSeconds`: L = g (Γ / 2πn)². */
export function calculateLengthForSwings(showSeconds: number, swings: number, gravity = STANDARD_GRAVITY): number {
  assertPositive(showSeconds, "showSeconds");
  assertPositive(swings, "swings");
  assertPositive(gravity, "gravity");
  return gravity * (showSeconds / (2 * Math.PI * swings)) ** 2;
}

/** Swings (small-angle) a pendulum of this length makes in `seconds`. */
export function calculateSwingsInTime(lengthMeters: number, seconds: number, gravity = STANDARD_GRAVITY): number {
  assertPositive(lengthMeters, "lengthMeters");
  assertPositive(gravity, "gravity");
  return (seconds * Math.sqrt(gravity / lengthMeters)) / (2 * Math.PI);
}

/** Where a pendulum making `swings` swings per show is at fraction `s` of the show, as cos(2π n s) of its swing. */
export function calculatePatternPosition(swings: number, fraction: number): number {
  return Math.cos(2 * Math.PI * swings * fraction);
}
