import { assertNonNegative, assertPositive } from "../core";
import { SOUND_SPEED_20C } from "./sound";

/**
 * Sound in the sea and in the air: speed, wavelength, absorption and spreading through a gap.
 *
 * - Speed: about 1500 m/s in seawater and 343 m/s in air at 20 °C. The speed does not depend on the pitch, so a
 *   high song and a low song arrive together; the wavelength λ = v / f does depend on it, and on the medium.
 * - Absorption in seawater (Thorp's formula, f in kHz, α in dB/km):
 *   α = 0.11 f²/(1 + f²) + 44 f²/(4100 + f²) + 2.75·10⁻⁴ f² + 0.003. Low notes lose very little, which is why
 *   whale songs below a few hundred hertz carry across oceans.
 * - A gap of width a: beyond it the sound spreads into a central beam bounded by the first quiet direction,
 *   sin θ = λ / a (single-slit diffraction). When λ ≥ a the sound fills the whole space behind the gap; when
 *   λ ≪ a it goes on as a narrow beam.
 *
 * Limitations: Thorp's fit holds from about 100 Hz to 50 kHz at 4 °C and 1 km depth (we also use it a little
 * below 100 Hz, where it stays small); no spreading loss, refraction or reflections; the gap is a slit in a
 * flat wall and only the central beam counts as heard.
 */

export const SEAWATER_SOUND_SPEED = 1500;
export const AIR_SOUND_SPEED = SOUND_SPEED_20C;
export type SoundMedium = "water" | "air";
export const soundSpeedIn = (medium: SoundMedium): number => (medium === "water" ? SEAWATER_SOUND_SPEED : AIR_SOUND_SPEED);

/** Thorp's seawater absorption, dB per km. */
export function calculateSeawaterAbsorption(frequencyHz: number): number {
  assertPositive(frequencyHz, "frequencyHz");
  const f2 = (frequencyHz / 1000) ** 2;
  return (0.11 * f2) / (1 + f2) + (44 * f2) / (4100 + f2) + 2.75e-4 * f2 + 0.003;
}

/** Absorption loss over a path in seawater, dB. */
export function calculateAbsorptionLoss(frequencyHz: number, distanceMeters: number): number {
  assertNonNegative(distanceMeters, "distanceMeters");
  return calculateSeawaterAbsorption(frequencyHz) * (distanceMeters / 1000);
}

/** Travel time, s. */
export function calculateSoundTravelTime(distanceMeters: number, medium: SoundMedium): number {
  assertNonNegative(distanceMeters, "distanceMeters");
  return distanceMeters / soundSpeedIn(medium);
}

/** Half-angle (radians) of the central beam behind a gap: asin(λ/a), or π/2 when λ ≥ a (it fills the space). */
export function calculateBeamHalfAngle(wavelengthMeters: number, gapMeters: number): number {
  assertPositive(wavelengthMeters, "wavelengthMeters");
  assertPositive(gapMeters, "gapMeters");
  return wavelengthMeters >= gapMeters ? Math.PI / 2 : Math.asin(wavelengthMeters / gapMeters);
}

/** True when a listener `angle` radians off the gap's straight-ahead line is inside the central beam. */
export function isInBeam(wavelengthMeters: number, gapMeters: number, angle: number): boolean {
  return Math.abs(angle) < calculateBeamHalfAngle(wavelengthMeters, gapMeters);
}
