import { assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * The slowly changing size of a driven, lightly damped oscillator, such as a wine glass sung at.
 *
 * The oscillator x'' + 2ζω₀ x' + ω₀² x = F cos ωt (F a force per unit mass, m/s²) oscillates at the driving
 * frequency with a complex amplitude a(t): x = Re[a(t) e^{iωt}]. For light damping (ζ ≪ 1) and driving near
 * resonance (ω ≈ ω₀), a obeys da/dt = −(γ + iΔ) a − iF/(2ω₀), with decay rate γ = ζω₀ and detuning Δ = ω₀ − ω
 * (the rotating-wave approximation). With the drive held steady over a step, this has the exact solution
 * a(t + dt) = a∞ + (a(t) − a∞) e^{−(γ + iΔ) dt}, with steady amplitude a∞ = −iF / (2ω₀ (γ + iΔ)). So the update is
 * stable for any step, and a glass ringing at 800 Hz can be followed at 60 frames a second.
 *
 * Steady size |a∞| = F / (2ω₀ √(γ² + Δ²)): a resonance peak of half-width γ (in rad/s), the same as the exact
 * formula near the peak. Without a drive the ringing dies away as e^{−γt}.
 *
 * Limitations: valid for ζ ≪ 1 and |ω − ω₀| ≪ ω₀ (far from resonance the response is tiny anyway); a linear
 * oscillator, so it says nothing about how the glass breaks, only how big the wobble gets.
 */

export interface Envelope {
  readonly re: number;
  readonly im: number;
}

export const QUIET: Envelope = Object.freeze({ re: 0, im: 0 });

export interface ResonatorSpec {
  readonly naturalHz: number;
  readonly dampingRatio: number;
}

function validate(spec: ResonatorSpec): void {
  assertPositive(spec.naturalHz, "naturalHz");
  assertPositive(spec.dampingRatio, "dampingRatio");
  if (spec.dampingRatio >= 0.1) {
    throw new RangeError("The envelope model needs light damping (dampingRatio below 0.1).");
  }
}

/** Size of the wobble, |a|. */
export const envelopeSize = (envelope: Envelope): number => Math.hypot(envelope.re, envelope.im);

/** The steady complex amplitude for a drive of `forcePerMass` (m/s²) at `drivingHz`. */
export function calculateSteadyEnvelope(spec: ResonatorSpec, drivingHz: number, forcePerMass: number): Envelope {
  validate(spec);
  assertPositive(drivingHz, "drivingHz");
  assertNonNegative(forcePerMass, "forcePerMass");
  const omega0 = 2 * Math.PI * spec.naturalHz;
  const gamma = spec.dampingRatio * omega0;
  const delta = omega0 - 2 * Math.PI * drivingHz;
  // −iF / (2ω₀(γ + iΔ)) = −iF(γ − iΔ) / (2ω₀(γ² + Δ²)) = F(−Δ − iγ) / (2ω₀(γ² + Δ²)).
  const scale = forcePerMass / (2 * omega0 * (gamma * gamma + delta * delta));
  return { re: -delta * scale, im: -gamma * scale };
}

/** Steady size F / (2ω₀ √(γ² + Δ²)). */
export function calculateSteadySize(spec: ResonatorSpec, drivingHz: number, forcePerMass: number): number {
  return envelopeSize(calculateSteadyEnvelope(spec, drivingHz, forcePerMass));
}

/**
 * Advances the envelope by dt seconds with the drive held steady. Pass forcePerMass 0 (any drivingHz) for free
 * ringing.
 */
export function stepEnvelope(envelope: Envelope, spec: ResonatorSpec, drivingHz: number, forcePerMass: number, dt: number): Envelope {
  assertNonNegative(dt, "dt");
  assertFiniteNumber(envelope.re, "envelope.re");
  assertFiniteNumber(envelope.im, "envelope.im");
  const steady = calculateSteadyEnvelope(spec, drivingHz, forcePerMass);
  const omega0 = 2 * Math.PI * spec.naturalHz;
  const gamma = spec.dampingRatio * omega0;
  const delta = omega0 - 2 * Math.PI * drivingHz;
  const decay = Math.exp(-gamma * dt);
  const cos = Math.cos(delta * dt);
  const sin = Math.sin(delta * dt);
  // (a − a∞) · e^{−γ dt} · e^{−iΔ dt}
  const dRe = envelope.re - steady.re;
  const dIm = envelope.im - steady.im;
  return {
    re: steady.re + decay * (dRe * cos + dIm * sin),
    im: steady.im + decay * (dIm * cos - dRe * sin),
  };
}

/** How far the drive may be detuned (Hz) and still reach `fraction` of the peak steady size: γ√(1/fraction² − 1)/2π. */
export function calculateDetuningWindow(spec: ResonatorSpec, fraction: number): number {
  validate(spec);
  if (!(fraction > 0 && fraction <= 1)) throw new RangeError("fraction must be in (0, 1].");
  return spec.dampingRatio * spec.naturalHz * Math.sqrt(1 / (fraction * fraction) - 1);
}

/** Time (s) for free ringing to fall to 1/e: 1/γ. */
export function calculateRingTime(spec: ResonatorSpec): number {
  validate(spec);
  return 1 / (spec.dampingRatio * 2 * Math.PI * spec.naturalHz);
}
