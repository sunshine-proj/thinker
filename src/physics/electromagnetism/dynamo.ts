import { assertNonNegative, assertPositive } from "../core";

/**
 * A bike dynamo (a DC generator) driving a load.
 *
 * Spinning at ω, the dynamo makes an EMF ε = k ω (k = N B A for its coil, in V·s/rad:
 * Faraday's law, so faster spinning gives more voltage). With coil resistance r and load R the
 * current is I = ε / (R + r) and the load sees V = I R. The current in the coil feels a
 * magnetic braking torque k I, so the more appliances there are (smaller R), the harder the
 * pedals push back. With bearing friction b ω and flywheel inertia J:
 *
 *   J ω' = −(k² / (R + r) + b) ω   between pedal strokes,
 *
 * whose exact solution is ω(t) = ω₀ e^(−λt) with λ = (k²/(R + r) + b)/J. A pedal stroke adds
 * angular momentum ΔL, so ω jumps by ΔL/J. Appliances in parallel combine as 1/R = Σ 1/Rᵢ, and
 * an appliance rated V₀, P₀ has resistance V₀²/P₀.
 *
 * SI units. Assumptions: an ideal DC dynamo (no commutator ripple), ohmic appliances, linear
 * friction. With no appliances switched on, R is infinite and only friction slows the wheel.
 */
export interface DynamoSpecification {
  /** EMF per unit angular speed k, V·s/rad. */
  readonly constant: number;
  readonly coilResistance: number;
  readonly inertia: number;
  /** Bearing friction b, N·m·s/rad. */
  readonly friction: number;
}

export function calculateApplianceResistance(ratedVolts: number, ratedWatts: number): number {
  assertPositive(ratedVolts, "ratedVolts");
  assertPositive(ratedWatts, "ratedWatts");
  return ratedVolts ** 2 / ratedWatts;
}

/** Parallel combination; Infinity when nothing is connected. */
export function calculateParallelLoad(resistances: readonly number[]): number {
  if (resistances.length === 0) return Number.POSITIVE_INFINITY;
  return 1 / resistances.reduce((sum, resistance) => {
    assertPositive(resistance, "resistance");
    return sum + 1 / resistance;
  }, 0);
}

function validate(spec: DynamoSpecification): void {
  assertPositive(spec.constant, "constant");
  assertNonNegative(spec.coilResistance, "coilResistance");
  assertPositive(spec.inertia, "inertia");
  assertNonNegative(spec.friction, "friction");
}

export function calculateDynamoCurrent(spec: DynamoSpecification, spin: number, load: number): number {
  validate(spec);
  assertNonNegative(spin, "spin");
  return Number.isFinite(load) ? (spec.constant * spin) / (load + spec.coilResistance) : 0;
}

/** Voltage across the appliances (the EMF itself when nothing is connected). */
export function calculateDynamoVoltage(spec: DynamoSpecification, spin: number, load: number): number {
  validate(spec);
  assertNonNegative(spin, "spin");
  return Number.isFinite(load) ? (spec.constant * spin * load) / (load + spec.coilResistance) : spec.constant * spin;
}

export function calculateDynamoDecayRate(spec: DynamoSpecification, load: number): number {
  validate(spec);
  const electrical = Number.isFinite(load) ? spec.constant ** 2 / (load + spec.coilResistance) : 0;
  return (electrical + spec.friction) / spec.inertia;
}

/** Exact spin after `seconds` with no pedalling. */
export function stepDynamo(spec: DynamoSpecification, spin: number, load: number, seconds: number): number {
  assertNonNegative(spin, "spin");
  assertNonNegative(seconds, "seconds");
  return spin * Math.exp(-calculateDynamoDecayRate(spec, load) * seconds);
}

/** Spin after a pedal stroke that adds angular momentum ΔL. */
export function pedalStroke(spec: DynamoSpecification, spin: number, angularImpulse: number): number {
  validate(spec);
  assertNonNegative(angularImpulse, "angularImpulse");
  return spin + angularImpulse / spec.inertia;
}

/** Electrical energy delivered to the load while the wheel coasts for `seconds` (exact). */
export function calculateLoadEnergy(spec: DynamoSpecification, spin: number, load: number, seconds: number): number {
  if (!Number.isFinite(load)) return 0;
  const lambda = calculateDynamoDecayRate(spec, load);
  const integralOfSpinSquared = (spin ** 2 * (1 - Math.exp(-2 * lambda * seconds))) / (2 * lambda);
  return ((spec.constant ** 2 * load) / (load + spec.coilResistance) ** 2) * integralOfSpinSquared;
}
