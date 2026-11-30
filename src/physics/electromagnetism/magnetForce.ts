import { VACUUM_PERMEABILITY, assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * Force between two magnets, modelled as magnetic dipoles of moments m₁ and m₂ (A·m²) facing
 * each other along the line that joins them. Unlike poles facing (attract): the force is
 *
 *   F = 3 μ₀ m₁ m₂ / (2π d⁴)   towards each other,   with energy U = −μ₀ m₁ m₂ / (2π d³);
 *
 * like poles facing (repel) give the same size of force pushing apart and U = +μ₀ m₁ m₂/(2π d³).
 * The force falls off very fast with distance: twice as far, sixteen times weaker.
 *
 * For a train magnet passing over a track magnet at height `gap`, the distance is
 * d = √(dx² + gap²) and the force along the track is F·dx/d (towards the magnet when
 * attracting), which is exactly −dU/dx for the energy above.
 *
 * SI units. Assumptions: point dipoles that stay facing each other (coaxial) as the train
 * passes; no eddy currents or saturation. Limitations: real magnets close together are not
 * points, so near contact the true force is smaller than this model says.
 */
export function calculateCoaxialDipoleForce(momentOne: number, momentTwo: number, distance: number): number {
  assertNonNegative(momentOne, "momentOne");
  assertNonNegative(momentTwo, "momentTwo");
  assertPositive(distance, "distance");
  return (3 * VACUUM_PERMEABILITY * momentOne * momentTwo) / (2 * Math.PI * distance ** 4);
}

/** Energy of two attracting coaxial dipoles (negative); repelling ones have the opposite sign. */
export function calculateCoaxialDipoleEnergy(momentOne: number, momentTwo: number, distance: number): number {
  assertNonNegative(momentOne, "momentOne");
  assertNonNegative(momentTwo, "momentTwo");
  assertPositive(distance, "distance");
  return -(VACUUM_PERMEABILITY * momentOne * momentTwo) / (2 * Math.PI * distance ** 3);
}

export type TrackMagnetMode = "attract" | "repel" | "off";

/** Force along the track (N) on a train magnet `dx` metres past a track magnet. */
export function calculateTrackMagnetForce(trackMoment: number, trainMoment: number, dx: number, gap: number, mode: TrackMagnetMode): number {
  assertFiniteNumber(dx, "dx");
  assertPositive(gap, "gap");
  if (mode === "off") return 0;
  const distance = Math.hypot(dx, gap);
  const pull = (calculateCoaxialDipoleForce(trackMoment, trainMoment, distance) * dx) / distance;
  return mode === "attract" ? -pull : pull;
}

/** Magnetic energy (J) of a train magnet `dx` metres past a track magnet. */
export function calculateTrackMagnetEnergy(trackMoment: number, trainMoment: number, dx: number, gap: number, mode: TrackMagnetMode): number {
  assertFiniteNumber(dx, "dx");
  assertPositive(gap, "gap");
  if (mode === "off") return 0;
  const energy = calculateCoaxialDipoleEnergy(trackMoment, trainMoment, Math.hypot(dx, gap));
  return mode === "attract" ? energy : -energy;
}
