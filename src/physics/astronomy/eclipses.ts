import {
  ASTRONOMICAL_UNIT,
  EARTH_GRAVITATIONAL_PARAMETER,
  EARTH_MEAN_RADIUS,
  EARTH_MOON_DISTANCE,
  EARTH_SIDEREAL_DAY,
  JULIAN_YEAR,
  MOON_GRAVITATIONAL_PARAMETER,
  MOON_MEAN_RADIUS,
  SOLAR_RADIUS,
  assertFiniteNumber,
  assertNonNegative,
  assertPositive,
} from "../core";
import { calculateEquatorialSpeed } from "./tides";

/**
 * Moon phases and eclipses (Eclipse Chaser, ROADMAP task 196).
 *
 * Phases. The Sun lights half of the Moon. Seen from Earth, the lit fraction of the disc is k = (1 − cos E) / 2,
 * where E is the Moon's angle from the Sun around Earth (its elongation): 0 at new moon, ½ at the quarters, 1 at
 * full moon. Measured anticlockwise as seen from above the north pole (the way the Moon goes round), angles up
 * to 180° are waxing and lit on the right as seen from the northern hemisphere.
 *
 * Shadows. The Sun is a disc, not a point, so a round body casts a dark cone (the umbra) inside a wider
 * half-shadow (the penumbra). By similar triangles, at a distance d behind the Moon the umbra's radius is
 * r_u = R_m − (R☉ − R_m) d / D_☉ and the penumbra's r_p = R_m + (R☉ + R_m) d / D_☉. If r_u < 0, the umbra has
 * ended before reaching the ground, and the Moon looks smaller than the Sun there: an annular "ring of fire".
 * Seen from a point a distance s from the shadow's axis, the Moon's centre is s (1/d − 1/D) away from the Sun's
 * centre, and the eclipse is total, annular, partial or absent depending on how the two discs (angular radii
 * R☉/D and R_m/d) overlap. The same similar triangles give Earth's umbra at the Moon, for lunar eclipses.
 *
 * Seasons. The Moon's orbit is tilted 5.145° to Earth's orbit, so at most new and full moons the Moon passes
 * above or below the Sun–Earth line and there is no eclipse. Only near the two "nodes", where the orbits cross,
 * is the Moon's latitude β = asin(sin i · sin Δ) small enough (Δ: the Moon's angle from the node).
 *
 * Units SI. Assumptions: circular Earth orbit (1 au), spherical Sun, Earth and Moon, the Moon's orbital speed
 * from vis-viva with its mean distance as the semi-major axis, no refraction in Earth's air (which makes real
 * lunar eclipse shadows about 2 % larger), and shadow ground speeds for a point on the equator under the Sun.
 */

export const MOON_ORBIT_TILT_RADIANS = (5.145 * Math.PI) / 180;
/** Moon–Earth distance at a close perigee and a far apogee, m. */
export const MOON_PERIGEE = 3.565e8;
export const MOON_APOGEE = 4.065e8;

/** Lit fraction of the Moon's disc for an elongation E (radians from the Sun, round Earth). */
export function calculateIlluminatedFraction(elongationRadians: number): number {
  assertFiniteNumber(elongationRadians, "elongationRadians");
  return (1 - Math.cos(elongationRadians)) / 2;
}

export type MoonPhase =
  | "new"
  | "waxing-crescent"
  | "first-quarter"
  | "waxing-gibbous"
  | "full"
  | "waning-gibbous"
  | "last-quarter"
  | "waning-crescent";

export const MOON_PHASES: readonly MoonPhase[] = Object.freeze(["new", "waxing-crescent", "first-quarter", "waxing-gibbous", "full", "waning-gibbous", "last-quarter", "waning-crescent"]);

const TURN = 2 * Math.PI;
const wrapAngle = (angle: number) => ((angle % TURN) + TURN) % TURN;

/** The named phase nearest to an elongation (anticlockwise from the Sun, radians): each name covers 45°. */
export function moonPhaseAt(elongationRadians: number): MoonPhase {
  assertFiniteNumber(elongationRadians, "elongationRadians");
  return MOON_PHASES[Math.round(wrapAngle(elongationRadians) / (Math.PI / 4)) % 8] as MoonPhase;
}

/** The elongation at the middle of a named phase, radians. */
export const phaseElongation = (phase: MoonPhase): number => (MOON_PHASES.indexOf(phase) * Math.PI) / 4;

/** True while the lit part grows (elongation between 0 and 180°): the right side is lit from the north. */
export const isWaxing = (elongationRadians: number): boolean => wrapAngle(elongationRadians) < Math.PI;

export interface ShadowSize {
  /** Umbra radius, m; negative means the umbra ended before this distance (the antumbra, of that size). */
  readonly umbra: number;
  readonly penumbra: number;
}

/** Shadow radii at a distance `behind` (m) a sphere of radius R lit by the Sun from `sunDistance` (m). */
export function calculateShadowSize(bodyRadius: number, behind: number, sunDistance = ASTRONOMICAL_UNIT): ShadowSize {
  assertPositive(bodyRadius, "bodyRadius");
  assertNonNegative(behind, "behind");
  assertPositive(sunDistance, "sunDistance");
  return {
    umbra: bodyRadius - ((SOLAR_RADIUS - bodyRadius) * behind) / sunDistance,
    penumbra: bodyRadius + ((SOLAR_RADIUS + bodyRadius) * behind) / sunDistance,
  };
}

/** Length of a body's umbra cone, m: L = R D / (R☉ − R). */
export function calculateUmbraLength(bodyRadius: number, sunDistance = ASTRONOMICAL_UNIT): number {
  assertPositive(bodyRadius, "bodyRadius");
  return (bodyRadius * sunDistance) / (SOLAR_RADIUS - bodyRadius);
}

/** The Moon's shadow on the ground under it, for a Moon–Earth (centre) distance. */
export function calculateMoonShadowOnEarth(moonDistance: number): ShadowSize {
  assertPositive(moonDistance, "moonDistance");
  return calculateShadowSize(MOON_MEAN_RADIUS, moonDistance - EARTH_MEAN_RADIUS);
}

/** Area shared by two discs of radii a and b whose centres are c apart (any units). */
export function calculateDiscOverlap(a: number, b: number, c: number): number {
  assertPositive(a, "a");
  assertPositive(b, "b");
  assertNonNegative(c, "c");
  if (c >= a + b) return 0;
  if (c <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
  const alpha = Math.acos((c * c + a * a - b * b) / (2 * c * a));
  const beta = Math.acos((c * c + b * b - a * a) / (2 * c * b));
  return a * a * (alpha - Math.sin(2 * alpha) / 2) + b * b * (beta - Math.sin(2 * beta) / 2);
}

export type SolarEclipseKind = "total" | "annular" | "partial" | "none";

export interface SkyView {
  /** Angular radii of the Sun and the Moon and the angle between their centres, radians. */
  readonly sunRadius: number;
  readonly moonRadius: number;
  readonly separation: number;
  readonly kind: SolarEclipseKind;
  /** Fraction of the Sun's disc hidden (0–1). */
  readonly covered: number;
}

/**
 * The Sun and Moon as seen from a point `offset` metres from the shadow's axis, on the ground under a Moon whose
 * centre is `moonDistance` from Earth's centre.
 */
export function calculateSkyView(offset: number, moonDistance: number): SkyView {
  assertNonNegative(offset, "offset");
  assertPositive(moonDistance, "moonDistance");
  const behind = moonDistance - EARTH_MEAN_RADIUS;
  const sunDistance = ASTRONOMICAL_UNIT + behind;
  const sunRadius = SOLAR_RADIUS / sunDistance;
  const moonRadius = MOON_MEAN_RADIUS / behind;
  const separation = offset * (1 / behind - 1 / sunDistance);
  let kind: SolarEclipseKind = "none";
  if (separation < sunRadius + moonRadius) kind = "partial";
  if (separation <= Math.abs(moonRadius - sunRadius)) kind = moonRadius >= sunRadius ? "total" : "annular";
  const covered = calculateDiscOverlap(sunRadius, moonRadius, separation) / (Math.PI * sunRadius ** 2);
  return { sunRadius, moonRadius, separation, kind, covered: Math.min(1, covered) };
}

/** The Moon's height above or below Earth's orbit (ecliptic latitude, radians) at an angle Δ from a node. */
export function calculateMoonLatitude(angleFromNode: number): number {
  assertFiniteNumber(angleFromNode, "angleFromNode");
  return Math.asin(Math.sin(MOON_ORBIT_TILT_RADIANS) * Math.sin(angleFromNode));
}

/** How far (m) the Moon's centre passes from the Sun–Earth line at new or full moon, Δ from a node. */
export function calculateSyzygyMiss(angleFromNode: number, moonDistance = EARTH_MOON_DISTANCE): number {
  assertPositive(moonDistance, "moonDistance");
  return Math.abs(moonDistance * Math.sin(calculateMoonLatitude(angleFromNode)));
}

/** Kind of solar eclipse somewhere on Earth at a new moon Δ from a node (the best spot on Earth). */
export function solarEclipseAtNewMoon(angleFromNode: number, moonDistance = EARTH_MOON_DISTANCE): SolarEclipseKind {
  const miss = calculateSyzygyMiss(angleFromNode, moonDistance);
  const shadow = calculateMoonShadowOnEarth(moonDistance);
  if (miss >= EARTH_MEAN_RADIUS + shadow.penumbra) return "none";
  // The shadow axis must hit the Earth for anyone to stand in the umbra or antumbra.
  if (miss >= EARTH_MEAN_RADIUS) return "partial";
  return shadow.umbra > 0 ? "total" : "annular";
}

export type LunarEclipseKind = "total" | "partial" | "penumbral" | "none";

/** Earth's shadow at the Moon's distance. */
export const calculateEarthShadowAtMoon = (moonDistance = EARTH_MOON_DISTANCE): ShadowSize => calculateShadowSize(EARTH_MEAN_RADIUS, moonDistance);

/** Kind of lunar eclipse at a full moon Δ from a node. */
export function lunarEclipseAtFullMoon(angleFromNode: number, moonDistance = EARTH_MOON_DISTANCE): LunarEclipseKind {
  const miss = calculateSyzygyMiss(angleFromNode, moonDistance);
  const shadow = calculateEarthShadowAtMoon(moonDistance);
  if (miss <= shadow.umbra - MOON_MEAN_RADIUS) return "total";
  if (miss < shadow.umbra + MOON_MEAN_RADIUS) return "partial";
  return miss < shadow.penumbra + MOON_MEAN_RADIUS ? "penumbral" : "none";
}

/** Mean synodic month (new moon to new moon), s. */
export const SYNODIC_MONTH = 29.530589 * 86400;

/** How far the Sun–Earth line turns past the Moon's nodes in one synodic month, radians (≈ 30.6°). */
export const NODE_SHIFT_PER_MONTH = (2 * Math.PI * SYNODIC_MONTH) / (346.62 * 86400);

/**
 * Speed (m/s) of the Moon's shadow over a point on the equator with the Sun overhead: the Moon's orbital speed
 * (vis-viva, mean distance as semi-major axis), less the turning of the Sun–Earth line, less Earth's spin.
 */
export function calculateShadowGroundSpeed(moonDistance: number): number {
  assertPositive(moonDistance, "moonDistance");
  const mu = EARTH_GRAVITATIONAL_PARAMETER + MOON_GRAVITATIONAL_PARAMETER;
  const orbital = Math.sqrt(mu * (2 / moonDistance - 1 / EARTH_MOON_DISTANCE));
  const sunLine = (moonDistance * 2 * Math.PI) / JULIAN_YEAR;
  return orbital - sunLine - calculateEquatorialSpeed(EARTH_MEAN_RADIUS, EARTH_SIDEREAL_DAY);
}
