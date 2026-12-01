import { assertNonNegative, assertPositive } from "../core";

/**
 * Electrons through two slits, one at a time (Double-Slit Paintball, ROADMAP task 200).
 *
 * Fraunhofer pattern of two slits of width a, centres d apart, seen on a wall at distance L, at the angle θ to a
 * point y on the wall (sin θ = y / √(y² + L²)):
 *
 *   I(θ) ∝ cos²(π d sin θ / λ) · sinc²(π a sin θ / λ),   sinc x = sin x / x.
 *
 * The cos² is the interference of the two slits (bright stripes λL/d apart); the sinc² is each slit's own
 * diffraction (the envelope, first dark at λL/a). Each electron lands at one random spot with probability ∝ I:
 * one dot at a time, the stripes appear. If a detector records which slit each electron goes through, the
 * interference term disappears and the pattern is the sum of the two single-slit patterns (they overlap almost
 * exactly, because d ≪ L): one broad hump, no stripes.
 *
 * Units SI. Assumptions: far field (L ≫ d²/λ), ideal slits in an opaque barrier, a monochromatic beam (one
 * wavelength), and a perfect which-slit detector.
 */
export interface TwoSlitSetup {
  readonly wavelength: number;
  readonly separation: number;
  readonly width: number;
  readonly distance: number;
  /** A which-slit detector is on: no interference. */
  readonly detector?: boolean;
}

const sinc = (x: number) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(x) / x);

function validate(setup: TwoSlitSetup): void {
  assertPositive(setup.wavelength, "wavelength");
  assertPositive(setup.separation, "separation");
  assertPositive(setup.width, "width");
  assertPositive(setup.distance, "distance");
  if (setup.width >= setup.separation) throw new RangeError("The slits must be narrower than their separation.");
}

/** Relative intensity at height y on the wall (1 in the middle). */
export function calculateTwoSlitIntensity(setup: TwoSlitSetup, y: number): number {
  validate(setup);
  const sin = y / Math.hypot(y, setup.distance);
  const envelope = sinc((Math.PI * setup.width * sin) / setup.wavelength) ** 2;
  return setup.detector ? envelope : Math.cos((Math.PI * setup.separation * sin) / setup.wavelength) ** 2 * envelope;
}

/** Distance between bright stripes, λL/d (small angles). */
export const calculateStripeSpacing = (setup: TwoSlitSetup): number => (setup.wavelength * setup.distance) / setup.separation;
/** First dark place of the envelope, λL/a (small angles): the central hump is twice this wide. */
export const calculateEnvelopeHalfWidth = (setup: TwoSlitSetup): number => (setup.wavelength * setup.distance) / setup.width;
/** First dark stripe beside the middle, λL/(2d). */
export const calculateFirstDarkStripe = (setup: TwoSlitSetup): number => calculateStripeSpacing(setup) / 2;

export interface HitSampler {
  readonly ys: readonly number[];
  /** Cumulative probability at each y (0 to 1). */
  readonly cdf: readonly number[];
}

/** A table for drawing hits on the wall between −halfHeight and +halfHeight from the exact intensity. */
export function createHitSampler(setup: TwoSlitSetup, halfHeight: number, points = 4001): HitSampler {
  assertPositive(halfHeight, "halfHeight");
  const ys: number[] = [];
  const cdf: number[] = [];
  let total = 0;
  let previous = 0;
  for (let i = 0; i < points; i += 1) {
    const y = -halfHeight + (2 * halfHeight * i) / (points - 1);
    const value = calculateTwoSlitIntensity(setup, y);
    if (i > 0) total += (value + previous) / 2;
    previous = value;
    ys.push(y);
    cdf.push(total);
  }
  return { ys, cdf: cdf.map((value) => value / total) };
}

/** The landing height for a uniform random number u in [0, 1) (inverse of the cumulative probability). */
export function sampleHit(sampler: HitSampler, u: number): number {
  assertNonNegative(u, "u");
  let low = 0;
  let high = sampler.cdf.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((sampler.cdf[middle] as number) < u) low = middle;
    else high = middle;
  }
  const c0 = sampler.cdf[low] as number;
  const c1 = sampler.cdf[high] as number;
  const t = c1 > c0 ? (u - c0) / (c1 - c0) : 0;
  return (sampler.ys[low] as number) + t * ((sampler.ys[high] as number) - (sampler.ys[low] as number));
}

/**
 * How alike two patterns are on the wall (−halfHeight to +halfHeight): the overlap Σ min(p, q) of the two
 * probability distributions over `bins` strips, 1 for identical patterns, 0 for patterns that never share a spot.
 */
export function calculatePatternOverlap(a: TwoSlitSetup, b: TwoSlitSetup, halfHeight: number, bins = 600): number {
  assertPositive(halfHeight, "halfHeight");
  const p: number[] = [];
  const q: number[] = [];
  for (let i = 0; i < bins; i += 1) {
    const y = -halfHeight + ((i + 0.5) * 2 * halfHeight) / bins;
    p.push(calculateTwoSlitIntensity(a, y));
    q.push(calculateTwoSlitIntensity(b, y));
  }
  const sp = p.reduce((sum, value) => sum + value, 0);
  const sq = q.reduce((sum, value) => sum + value, 0);
  return p.reduce((sum, value, i) => sum + Math.min(value / sp, (q[i] as number) / sq), 0);
}
