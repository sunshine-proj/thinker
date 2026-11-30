import { assertFiniteNumber, assertPositive } from "../core";

/**
 * Where an underwater object appears to an eye above a flat water surface.
 *
 * Coordinates are in metres: x is horizontal, y is height, and the flat surface is y = 0
 * (the eye is above it, y > 0; the object is below it, y < 0).
 *
 * The light from the object leaves the water at the surface point P where Snell's law
 * holds: n_object · sin θ_object = n_eye · sin θ_eye, with both angles measured from the
 * vertical normal. P is found by bisection, because the mismatch
 * n_object sin θ_object − n_eye sin θ_eye grows steadily as P moves from above the object
 * towards the eye.
 *
 * The eye sees the object along the straight air ray coming from P. Following the usual
 * textbook convention, the image is placed where that ray, extended back below the surface,
 * crosses the vertical line through the object:
 *
 *   apparent depth = real depth · tan θ_object / tan θ_eye.
 *
 * Looking straight down this becomes real depth · n_eye / n_object (about 3/4 of the real
 * depth for water seen from air). Looking more obliquely makes the object look shallower
 * still.
 *
 * Limitations: rays only, a flat and still surface, one refractive index (no dispersion),
 * and a single "vertical-line" image point. In reality an oblique image is slightly
 * astigmatic, so with two eyes the brain may place it a little to one side of the vertical
 * line; the vertical-line point is a fair, standard approximation for a game.
 */
export interface ApparentPosition {
  /** Horizontal position of the image, m (the same as the object's, by the convention above). */
  readonly x: number;
  /** Height of the image, m (negative: below the surface, but shallower than the object). */
  readonly y: number;
  /** Real depth of the object below the surface, m. */
  readonly realDepth: number;
  /** Apparent depth of the image below the surface, m. */
  readonly apparentDepth: number;
  /** Where the light leaves the water, m along the surface. */
  readonly surfaceX: number;
  /** Angle of the ray from the vertical inside the water, degrees. */
  readonly objectAngleDegrees: number;
  /** Angle of the ray from the vertical in the air, degrees. */
  readonly eyeAngleDegrees: number;
}

const toDegrees = (radians: number) => (radians * 180) / Math.PI;
/** Below this horizontal separation (m) the view counts as straight down. */
const STRAIGHT_DOWN_TOLERANCE = 1e-9;
const BISECTION_STEPS = 80;

export function findApparentPosition(
  eye: { readonly x: number; readonly y: number },
  object: { readonly x: number; readonly y: number },
  objectIndex: number,
  eyeIndex = 1,
): ApparentPosition {
  for (const [value, name] of [[eye.x, "eye.x"], [eye.y, "eye.y"], [object.x, "object.x"], [object.y, "object.y"]] as const) {
    assertFiniteNumber(value, name);
  }
  assertPositive(objectIndex, "objectIndex");
  assertPositive(eyeIndex, "eyeIndex");
  if (eye.y <= 0) {
    throw new RangeError("The eye must be above the surface (eye.y > 0).");
  }
  if (object.y >= 0) {
    throw new RangeError("The object must be below the surface (object.y < 0).");
  }

  const realDepth = -object.y;
  const height = eye.y;
  const separation = eye.x - object.x;
  if (Math.abs(separation) < STRAIGHT_DOWN_TOLERANCE) {
    const apparentDepth = (realDepth * eyeIndex) / objectIndex;
    return { x: object.x, y: -apparentDepth, realDepth, apparentDepth, surfaceX: object.x, objectAngleDegrees: 0, eyeAngleDegrees: 0 };
  }

  // Distance u of P from the point above the object, towards the eye (0 < u < |separation|).
  const span = Math.abs(separation);
  const mismatch = (u: number) =>
    objectIndex * (u / Math.hypot(u, realDepth)) - eyeIndex * ((span - u) / Math.hypot(span - u, height));
  let low = 0;
  let high = span;
  for (let step = 0; step < BISECTION_STEPS; step += 1) {
    const middle = (low + high) / 2;
    if (mismatch(middle) < 0) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const u = (low + high) / 2;
  const objectAngle = Math.atan2(u, realDepth);
  const eyeAngle = Math.atan2(span - u, height);
  // tan θ_object / tan θ_eye, written without dividing by a tiny tangent.
  const apparentDepth = (u * height) / (span - u);
  return {
    x: object.x,
    y: -apparentDepth,
    realDepth,
    apparentDepth,
    surfaceX: object.x + Math.sign(separation) * u,
    objectAngleDegrees: toDegrees(objectAngle),
    eyeAngleDegrees: toDegrees(eyeAngle),
  };
}
