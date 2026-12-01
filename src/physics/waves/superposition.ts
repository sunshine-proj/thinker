import { assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * Superposition of sine waves of one frequency, travelling the same way along a line.
 *
 * A wave A cos(ωt − kx + φ) is described by its phasor A e^{iφ}: the size is the amplitude and the angle is
 * how far ahead in its cycle it is. Where waves meet, the displacements add, so the phasors add. Two waves of
 * the same amplitude cancel when they are half a cycle apart (destructive interference) and double when they are
 * in step (constructive). A wave from a source x metres away arrives kx = 2πx/λ later in its cycle, so moving a
 * source changes the phase at the listener.
 *
 * Limitations: one frequency, a lossless line (no spreading or absorption) and steady waves; a wave that has
 * not reached a point yet contributes nothing there (`travellingDisplacement`).
 */

export interface Phasor {
  readonly amplitude: number;
  /** Phase in radians. */
  readonly phase: number;
}

const normalise = (phase: number) => {
  const turn = 2 * Math.PI;
  const value = ((phase % turn) + turn) % turn;
  return value === turn ? 0 : value;
};

export function addPhasors(phasors: readonly Phasor[]): Phasor {
  let re = 0;
  let im = 0;
  for (const phasor of phasors) {
    assertNonNegative(phasor.amplitude, "amplitude");
    assertFiniteNumber(phasor.phase, "phase");
    re += phasor.amplitude * Math.cos(phasor.phase);
    im += phasor.amplitude * Math.sin(phasor.phase);
  }
  const amplitude = Math.hypot(re, im);
  return { amplitude, phase: amplitude < 1e-15 ? 0 : normalise(Math.atan2(im, re)) };
}

/** The wave that cancels this one exactly: same size, half a cycle (π) apart. */
export function calculateCancellingPhasor(wave: Phasor): Phasor {
  assertNonNegative(wave.amplitude, "amplitude");
  return { amplitude: wave.amplitude, phase: normalise(wave.phase + Math.PI) };
}

/** Phase change of a wave that has travelled `distance` (m): −2π distance / λ. */
export function calculatePropagationPhase(distanceMeters: number, wavelengthMeters: number): number {
  assertFiniteNumber(distanceMeters, "distanceMeters");
  assertPositive(wavelengthMeters, "wavelengthMeters");
  return normalise((-2 * Math.PI * distanceMeters) / wavelengthMeters);
}

/**
 * Displacement at (x, t) of a wave switched on at time `startTime` at position `sourceX` and moving towards +x
 * at `speed`: A cos(ω(t − (x − sourceX)/v) + φ) once the front has arrived, and 0 before.
 */
export function travellingDisplacement(wave: Phasor, frequencyHz: number, speed: number, sourceX: number, startTime: number, x: number, t: number): number {
  assertPositive(frequencyHz, "frequencyHz");
  assertPositive(speed, "speed");
  const delay = (x - sourceX) / speed;
  if (x < sourceX || t - startTime < delay) return 0;
  return wave.amplitude * Math.cos(2 * Math.PI * frequencyHz * (t - delay) + wave.phase);
}
