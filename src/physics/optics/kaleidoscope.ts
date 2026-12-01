import { assertFiniteNumber } from "../core";

/**
 * Images in two plane mirrors hinged at the origin (a kaleidoscope).
 *
 * Mirror 1 lies along the positive x axis and mirror 2 along the direction at `angle` (radians,
 * counter-clockwise); both are half-lines starting at the hinge, reflecting on the side that faces the wedge
 * between them. An object in the wedge has images that come from repeated reflection, by the law of
 * reflection: each image is the mirror image of the previous one in a mirror line. There are two chains, one
 * starting with each mirror, and the reflections alternate. A chain stops when its latest image lies behind
 * the next mirror (on its non-reflecting side), because no light from the mirror can reach the eye from there.
 * When 360°/angle is a whole number n, the two chains meet in the same final image and there are n − 1 images:
 * with the object, n copies in a closed pattern. For an odd n the chains meet only if the object is on the
 * bisector; otherwise, and for any angle that does not divide 360°, the last two images do not line up and
 * the pattern has a seam.
 *
 * An image is described by the transformation that makes it: a rotation about the hinge, after a flip in
 * mirror 1's line if the number of reflections is odd. Reflection in the line at angle α maps
 * (rotation a, flip f) to (2α − a, not f).
 *
 * Limitations: ideal, infinitely long mirrors seen from anywhere in the wedge (in a real kaleidoscope the far
 * images are dimmer and only part of them may be visible through the eyehole), and points only: an extended
 * drawing is made of the images of its points.
 */

export interface MirrorPoint {
  readonly x: number;
  readonly y: number;
}

export interface MirrorImage {
  readonly point: MirrorPoint;
  /** Rotation about the hinge, radians, applied after the flip. */
  readonly rotation: number;
  /** True for an odd number of reflections: the image is back to front. */
  readonly flipped: boolean;
  readonly reflections: number;
  /** Which mirror the chain started with. */
  readonly chain: 1 | 2;
  /** The mirrors in order, such as "12" for mirror 1 then mirror 2; a stable key for the image. */
  readonly sequence: string;
}

/** Tolerance (relative to the point's distance from the hinge) for two images being the same. */
const SAME_IMAGE = 1e-7;
const MAX_REFLECTIONS = 400;

function validateAngle(angle: number): void {
  assertFiniteNumber(angle, "angle");
  if (!(angle > 0) || angle > Math.PI + 1e-12) {
    throw new RangeError("The angle between the mirrors must be more than 0 and at most 180°.");
  }
}

/** Applies an image's transformation to a point (for drawing the image of a whole picture). */
export function transformByImage(image: Pick<MirrorImage, "rotation" | "flipped">, point: MirrorPoint): MirrorPoint {
  const y = image.flipped ? -point.y : point.y;
  const cos = Math.cos(image.rotation);
  const sin = Math.sin(image.rotation);
  return { x: cos * point.x - sin * y, y: sin * point.x + cos * y };
}

/** Distance in front of a mirror line at `lineAngle` (positive on the wedge side). */
function inFront(point: MirrorPoint, mirror: 1 | 2, angle: number): number {
  return mirror === 1 ? point.y : Math.sin(angle) * point.x - Math.cos(angle) * point.y;
}

/** True when the point lies inside the wedge between the mirrors (not on them). */
export function isInsideWedge(point: MirrorPoint, angle: number): boolean {
  validateAngle(angle);
  return inFront(point, 1, angle) > 0 && inFront(point, 2, angle) > 0;
}

/** All distinct images of a point inside the wedge (the object itself is not included). */
export function findMirrorImages(point: MirrorPoint, angle: number): MirrorImage[] {
  validateAngle(angle);
  assertFiniteNumber(point.x, "point.x");
  assertFiniteNumber(point.y, "point.y");
  if (!isInsideWedge(point, angle)) {
    throw new RangeError("The object must be inside the wedge between the mirrors.");
  }
  const tolerance = SAME_IMAGE * Math.max(1, Math.hypot(point.x, point.y));
  const images: MirrorImage[] = [];
  for (const chain of [1, 2] as const) {
    let current = { point, rotation: 0, flipped: false };
    let mirror: 1 | 2 = chain;
    let sequence = "";
    for (let count = 1; count <= MAX_REFLECTIONS; count += 1) {
      if (!(inFront(current.point, mirror, angle) > tolerance)) break;
      const lineAngle = mirror === 1 ? 0 : angle;
      const next = { rotation: 2 * lineAngle - current.rotation, flipped: !current.flipped };
      sequence += String(mirror);
      const image: MirrorImage = { point: transformByImage(next, point), ...next, reflections: count, chain, sequence };
      if (!images.some((other) => Math.hypot(other.point.x - image.point.x, other.point.y - image.point.y) <= tolerance * 10)) {
        images.push(image);
      }
      current = image;
      mirror = mirror === 1 ? 2 : 1;
    }
  }
  return images;
}

/** The number of copies you see: the object and its images. */
export function countCopies(point: MirrorPoint, angle: number): number {
  return findMirrorImages(point, angle).length + 1;
}

/** The textbook count for a whole-number 360°/angle: n − 1 images. Returns null when 360°/angle is not whole. */
export function calculateImageCountFormula(angle: number, tolerance = 1e-9): number | null {
  validateAngle(angle);
  const n = (2 * Math.PI) / angle;
  return Math.abs(n - Math.round(n)) <= tolerance * n ? Math.round(n) - 1 : null;
}

/**
 * True when the copies close into a pattern with no seam: 360°/angle is a whole number n and there are exactly
 * n copies (for odd n that needs the object on the bisector).
 */
export function isSeamlessPattern(point: MirrorPoint, angle: number): boolean {
  const formula = calculateImageCountFormula(angle, 1e-6);
  return formula !== null && countCopies(point, angle) === formula + 1;
}
