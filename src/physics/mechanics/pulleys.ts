import { STANDARD_GRAVITY, assertPositive } from "../core";

/**
 * Lifting with a block and tackle: the load hangs from n rope segments, so the effort needed is
 * the weight divided by n (the mechanical advantage), but the rope must be pulled n times as far.
 * Each pulley wastes a little work in friction; with n pulleys of efficiency η each, the whole
 * system has efficiency ηⁿ:
 *
 *   effort F = m g / (n ηⁿ),   rope pulled = n h,   work done = F · n h = m g h / ηⁿ.
 *
 * So more pulleys make lifting easier (less force) but never save work, and with real
 * (η < 1) pulleys they cost a little more. A puller of power P moves the rope at P / F, so the
 * load rises at P ηⁿ / (m g).
 *
 * SI units. Assumptions: a massless, inextensible rope, n pulleys for n supporting segments,
 * a steady slow lift (no acceleration phases) and the same efficiency for every pulley.
 */
export function calculatePulleyEffort(massKg: number, segments: number, efficiency: number, gravity = STANDARD_GRAVITY): number {
  validate(massKg, segments, efficiency);
  assertPositive(gravity, "gravity");
  return (massKg * gravity) / (segments * efficiency ** segments);
}

export function calculateRopePulled(liftHeight: number, segments: number): number {
  assertPositive(liftHeight, "liftHeight");
  if (!Number.isInteger(segments) || segments < 1) {
    throw new RangeError("segments must be a whole number of at least 1.");
  }
  return segments * liftHeight;
}

/** Work the puller does to lift the load by `liftHeight`: m g h / ηⁿ. */
export function calculatePulleyWork(massKg: number, liftHeight: number, segments: number, efficiency: number, gravity = STANDARD_GRAVITY): number {
  validate(massKg, segments, efficiency);
  assertPositive(liftHeight, "liftHeight");
  return (massKg * gravity * liftHeight) / efficiency ** segments;
}

/** Speed at which the load rises for a puller working at `power` watts: P ηⁿ / (m g). */
export function calculateLiftSpeed(massKg: number, segments: number, efficiency: number, power: number, gravity = STANDARD_GRAVITY): number {
  validate(massKg, segments, efficiency);
  assertPositive(power, "power");
  return (power * efficiency ** segments) / (massKg * gravity);
}

function validate(massKg: number, segments: number, efficiency: number): void {
  assertPositive(massKg, "massKg");
  if (!Number.isInteger(segments) || segments < 1) {
    throw new RangeError("segments must be a whole number of at least 1.");
  }
  if (!(efficiency > 0 && efficiency <= 1)) {
    throw new RangeError("efficiency must be in (0, 1].");
  }
}
