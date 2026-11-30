import { STANDARD_GRAVITY, assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * A simple trebuchet: a rigid arm on a pivot with a counterweight on the short end and the
 * projectile on the long end.
 *
 * The arm angle θ is the direction of the long end, measured anticlockwise from the
 * horizontal, so the projectile sits at pivot + b(cos θ, sin θ) and the counterweight at
 * pivot − a(cos θ, sin θ). With a uniform arm of mass m_arm from −a to b, the moment of
 * inertia about the pivot is
 *
 *   I = m b² + M a² + m_arm (a³ + b³) / (3 (a + b)),
 *
 * the potential energy (relative to the pivot) is U = g K sin θ with
 * K = m b − M a + m_arm (b − a) / 2, and the equation of motion is
 *
 *   I θ'' = −g K cos θ.
 *
 * A heavy counterweight makes K negative, so the arm swings the long end up and over. It is
 * integrated with RK4. When the projectile is let go, it leaves along the tangent with
 * speed b|ω|: velocity = b ω (−sin θ, cos θ).
 *
 * Inputs and outputs are SI (m, kg, rad, s). Assumptions: a fixed (not hinged) counterweight,
 * no sling, a frictionless pivot, a rigid arm and no air resistance. Limitations: a real
 * trebuchet with a hinged counterweight and a sling throws further than this model.
 */
export interface TrebuchetSpecification {
  readonly pivotHeight: number;
  readonly shortArm: number;
  readonly longArm: number;
  readonly counterweightMass: number;
  readonly projectileMass: number;
  readonly armMass: number;
  readonly gravity?: number;
}

export interface TrebuchetArm {
  /** Direction of the long end, rad, anticlockwise from horizontal. */
  readonly angle: number;
  /** dθ/dt, rad/s (negative while the long end swings up and forwards). */
  readonly angularVelocity: number;
}

function validate(spec: TrebuchetSpecification): void {
  assertPositive(spec.pivotHeight, "pivotHeight");
  assertPositive(spec.shortArm, "shortArm");
  assertPositive(spec.longArm, "longArm");
  assertPositive(spec.counterweightMass, "counterweightMass");
  assertPositive(spec.projectileMass, "projectileMass");
  assertNonNegative(spec.armMass, "armMass");
  assertPositive(spec.gravity ?? STANDARD_GRAVITY, "gravity");
}

export function calculateTrebuchetInertia(spec: TrebuchetSpecification): number {
  validate(spec);
  const { shortArm: a, longArm: b } = spec;
  return spec.projectileMass * b * b + spec.counterweightMass * a * a + (spec.armMass * (a ** 3 + b ** 3)) / (3 * (a + b));
}

/** K in U = g K sin θ: the arm's mass imbalance, kg·m. Negative when the counterweight wins. */
export function calculateTrebuchetImbalance(spec: TrebuchetSpecification): number {
  validate(spec);
  return spec.projectileMass * spec.longArm - spec.counterweightMass * spec.shortArm + (spec.armMass * (spec.longArm - spec.shortArm)) / 2;
}

/** Total mechanical energy of the swinging arm, J (potential measured from the pivot height). */
export function calculateTrebuchetEnergy(spec: TrebuchetSpecification, arm: TrebuchetArm): number {
  const g = spec.gravity ?? STANDARD_GRAVITY;
  return 0.5 * calculateTrebuchetInertia(spec) * arm.angularVelocity ** 2 + g * calculateTrebuchetImbalance(spec) * Math.sin(arm.angle);
}

/** One RK4 step of I θ'' = −g K cos θ. */
export function stepTrebuchet(spec: TrebuchetSpecification, arm: TrebuchetArm, dt: number): TrebuchetArm {
  assertPositive(dt, "dt");
  assertFiniteNumber(arm.angle, "angle");
  assertFiniteNumber(arm.angularVelocity, "angularVelocity");
  const g = spec.gravity ?? STANDARD_GRAVITY;
  const coefficient = (-g * calculateTrebuchetImbalance(spec)) / calculateTrebuchetInertia(spec);
  const acceleration = (angle: number) => coefficient * Math.cos(angle);
  const k1v = acceleration(arm.angle);
  const k1x = arm.angularVelocity;
  const k2v = acceleration(arm.angle + (dt / 2) * k1x);
  const k2x = arm.angularVelocity + (dt / 2) * k1v;
  const k3v = acceleration(arm.angle + (dt / 2) * k2x);
  const k3x = arm.angularVelocity + (dt / 2) * k2v;
  const k4v = acceleration(arm.angle + dt * k3x);
  const k4x = arm.angularVelocity + dt * k3v;
  return {
    angle: arm.angle + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    angularVelocity: arm.angularVelocity + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
  };
}

/** Where the projectile is and how it moves at the moment it is let go (pivot at x = 0). */
export function calculateTrebuchetRelease(spec: TrebuchetSpecification, arm: TrebuchetArm): { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number } {
  validate(spec);
  const b = spec.longArm;
  return {
    x: b * Math.cos(arm.angle),
    y: spec.pivotHeight + b * Math.sin(arm.angle),
    vx: -b * arm.angularVelocity * Math.sin(arm.angle),
    vy: b * arm.angularVelocity * Math.cos(arm.angle),
  };
}
