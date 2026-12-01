import { assertFiniteNumber, assertNonNegative, assertPositive } from "../core";
import { calculateImageDistance } from "./thinLens";

/**
 * A refracting (Keplerian) telescope: two converging thin lenses in a tube.
 *
 * The objective (focal length f_o) makes a real, upside-down image of a far object at dᵢ = 1/(1/f_o − 1/dₒ),
 * which is f_o for an object at infinity and a little more for a nearer one. The eyepiece (f_e) is a magnifying
 * glass for that image. The light leaves parallel, so a relaxed eye sees it sharp, when the image sits at the
 * eyepiece's focal point: lens separation L = dᵢ + f_e. Then the image looks M = dᵢ / f_e times wider than the
 * object does to the naked eye (M = f_o / f_e for an object at infinity), and upside down.
 *
 * Focus: with the eyepiece a distance s behind the objective's image, the light leaving it has vergence
 * V = 1/f_e − 1/s (diopters; 0 = parallel, negative = diverging, positive = converging). An eye relaxed for
 * infinity can bring diverging light into focus by accommodating up to A diopters, but cannot focus
 * converging light. Any vergence outside [−A, 0] is defocus, and the blur it makes is an angle of
 * (defocus × beam width) radians, where the beam is the exit pupil D·f_e/f_o or the eye's pupil if smaller.
 *
 * Brightness: a magnified extended object (a planet, a nebula) spreads its light over a larger angle. Its
 * surface brightness relative to the naked eye is (exit pupil / eye pupil)², capped at 1, so too much
 * magnification makes a faint object fade away.
 *
 * Limitations: thin lenses, paraxial (small-angle) optics, no aberrations, no diffraction limit, no light
 * lost in the glass, and the eye right at the eyepiece. Lengths in metres, angles in radians.
 */

export interface TelescopeSetup {
  readonly objectiveFocalLength: number;
  readonly eyepieceFocalLength: number;
  /** Diameter of the objective lens, m. */
  readonly aperture: number;
}

export interface ObserverEye {
  /** Pupil diameter, m (about 6 mm in the dark). */
  readonly pupil: number;
  /** How much the eye can accommodate beyond relaxed, diopters. */
  readonly accommodation: number;
}

function validateSetup(setup: TelescopeSetup): void {
  assertPositive(setup.objectiveFocalLength, "objectiveFocalLength");
  assertPositive(setup.eyepieceFocalLength, "eyepieceFocalLength");
  assertPositive(setup.aperture, "aperture");
}

/** Where the objective puts its image, measured from the objective, m. Infinity is allowed for the object. */
export function calculateObjectiveImageDistance(objectiveFocalLength: number, objectDistance: number): number {
  assertPositive(objectiveFocalLength, "objectiveFocalLength");
  if (objectDistance === Number.POSITIVE_INFINITY) {
    return objectiveFocalLength;
  }
  assertPositive(objectDistance, "objectDistance");
  if (objectDistance <= objectiveFocalLength) {
    throw new RangeError("The object must be farther away than the objective's focal length to make a real image.");
  }
  return calculateImageDistance(objectiveFocalLength, objectDistance) as number;
}

/** Lens separation that sends parallel light to a relaxed eye: L = dᵢ + f_e. */
export function calculateFocusSeparation(setup: TelescopeSetup, objectDistance: number): number {
  validateSetup(setup);
  return calculateObjectiveImageDistance(setup.objectiveFocalLength, objectDistance) + setup.eyepieceFocalLength;
}

/** Angular magnification when in focus for a relaxed eye: dᵢ / f_e (f_o / f_e for an object at infinity). */
export function calculateTelescopeMagnification(setup: TelescopeSetup, objectDistance = Number.POSITIVE_INFINITY): number {
  validateSetup(setup);
  return calculateObjectiveImageDistance(setup.objectiveFocalLength, objectDistance) / setup.eyepieceFocalLength;
}

/** Diameter of the beam leaving the eyepiece: D f_e / f_o. */
export function calculateExitPupil(setup: TelescopeSetup): number {
  validateSetup(setup);
  return (setup.aperture * setup.eyepieceFocalLength) / setup.objectiveFocalLength;
}

/** Vergence of the light leaving the eyepiece, diopters: V = 1/f_e − 1/s, with s the image-to-eyepiece distance. */
export function calculateEyepieceVergence(setup: TelescopeSetup, objectDistance: number, separation: number): number {
  validateSetup(setup);
  assertFiniteNumber(separation, "separation");
  const gap = separation - calculateObjectiveImageDistance(setup.objectiveFocalLength, objectDistance);
  if (gap === 0) {
    return Number.POSITIVE_INFINITY;
  }
  return 1 / setup.eyepieceFocalLength - 1 / gap;
}

/** Defocus the eye cannot remove, diopters: 0 for vergence in [−A, 0]. */
export function calculateViewDefocus(vergence: number, eye: ObserverEye): number {
  assertNonNegative(eye.accommodation, "accommodation");
  if (Number.isNaN(vergence)) throw new RangeError("vergence must be a number.");
  return Math.max(0, vergence, -eye.accommodation - vergence);
}

/** Angular blur (radians, as seen through the eyepiece) of a point of the object. */
export function calculateBlurAngle(setup: TelescopeSetup, eye: ObserverEye, objectDistance: number, separation: number): number {
  assertPositive(eye.pupil, "pupil");
  const defocus = calculateViewDefocus(calculateEyepieceVergence(setup, objectDistance, separation), eye);
  return defocus * Math.min(calculateExitPupil(setup), eye.pupil);
}

/** Surface brightness of an extended object compared with the naked eye: (exit pupil / eye pupil)², at most 1. */
export function calculateRelativeSurfaceBrightness(setup: TelescopeSetup, eye: ObserverEye): number {
  assertPositive(eye.pupil, "pupil");
  return Math.min(1, (calculateExitPupil(setup) / eye.pupil) ** 2);
}

/**
 * How wide something that spans `trueAngle` radians to the naked eye looks through the focused telescope
 * (small angles): the objective's image is dᵢ/dₒ times the object's size, and the eyepiece shows it over f_e,
 * so the angle grows by dᵢ / f_e.
 */
export function calculateApparentAngle(setup: TelescopeSetup, trueAngle: number, objectDistance = Number.POSITIVE_INFINITY): number {
  assertNonNegative(trueAngle, "trueAngle");
  return trueAngle * calculateTelescopeMagnification(setup, objectDistance);
}
