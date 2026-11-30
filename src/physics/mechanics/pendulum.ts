import { assertPositive } from "../core";

/**
 * Free fall and the pendulum under different gravity.
 *
 * Dropped from rest through a height h, an object takes t = √(2h/g) and hits at v = √(2gh). A simple pendulum of length
 * L has the small-angle period T₀ = 2π√(L/g), independent of its mass. For a release angle θ₀ the exact period is
 * T = (2/π) K(sin(θ₀/2)) T₀, with K the complete elliptic integral of the first kind, computed here with the
 * arithmetic-geometric mean K(k) = π / (2 AGM(1, √(1 − k²))); it is 1.7 % longer than T₀ at 20° and 7.4 % at 40°.
 *
 * Limitations: no air resistance, a point bob on a massless inextensible string, a uniform field and no friction at the
 * pivot. Free fall is vertical and the height is small compared with the planet's radius.
 */
export function calculateFallTime(heightMeters: number, gravity: number): number {
  assertPositive(heightMeters, "heightMeters");
  assertPositive(gravity, "gravity");
  return Math.sqrt((2 * heightMeters) / gravity);
}

export function calculateImpactSpeed(heightMeters: number, gravity: number): number {
  assertPositive(heightMeters, "heightMeters");
  assertPositive(gravity, "gravity");
  return Math.sqrt(2 * gravity * heightMeters);
}

export function calculatePendulumPeriod(lengthMeters: number, gravity: number): number {
  assertPositive(lengthMeters, "lengthMeters");
  assertPositive(gravity, "gravity");
  return 2 * Math.PI * Math.sqrt(lengthMeters / gravity);
}

export function calculateExactPendulumPeriod(lengthMeters: number, gravity: number, amplitudeDegrees: number): number {
  if (!(amplitudeDegrees > 0 && amplitudeDegrees < 180)) {
    throw new RangeError("The amplitude must be between 0 and 180 degrees.");
  }
  const k = Math.sin((amplitudeDegrees * Math.PI) / 360);
  let a = 1;
  let g = Math.sqrt(1 - k * k);
  for (let i = 0; i < 40; i += 1) {
    [a, g] = [(a + g) / 2, Math.sqrt(a * g)];
  }
  const complete = Math.PI / (2 * a);
  return ((2 / Math.PI) * complete) * calculatePendulumPeriod(lengthMeters, gravity);
}

/** Small-angle swing: θ(t) = θ₀ cos(2πt/T₀), in degrees. */
export function calculateSmallAngleSwing(lengthMeters: number, gravity: number, amplitudeDegrees: number, timeSeconds: number): number {
  return amplitudeDegrees * Math.cos((2 * Math.PI * timeSeconds) / calculatePendulumPeriod(lengthMeters, gravity));
}

export interface PendulumState {
  /** Angle from straight down, rad (positive: swung to the right). */
  readonly angle: number;
  readonly angularVelocity: number;
}

/**
 * One RK4 step of the full (not small-angle) pendulum equation θ'' = −(g/L) sin θ, for swings
 * of any size. The bob is at pivot + L(sin θ, −cos θ) and moves with velocity L ω (cos θ, sin θ).
 */
export function stepPendulum(state: PendulumState, lengthMeters: number, gravity: number, dt: number): PendulumState {
  assertPositive(lengthMeters, "lengthMeters");
  assertPositive(gravity, "gravity");
  assertPositive(dt, "dt");
  const k = gravity / lengthMeters;
  const acceleration = (angle: number) => -k * Math.sin(angle);
  const k1v = acceleration(state.angle);
  const k1x = state.angularVelocity;
  const k2v = acceleration(state.angle + (dt / 2) * k1x);
  const k2x = state.angularVelocity + (dt / 2) * k1v;
  const k3v = acceleration(state.angle + (dt / 2) * k2x);
  const k3x = state.angularVelocity + (dt / 2) * k2v;
  const k4v = acceleration(state.angle + dt * k3x);
  const k4x = state.angularVelocity + dt * k3v;
  return {
    angle: state.angle + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    angularVelocity: state.angularVelocity + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
  };
}
