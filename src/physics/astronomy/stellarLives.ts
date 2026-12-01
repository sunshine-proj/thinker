import { SOLAR_EFFECTIVE_TEMPERATURE, SOLAR_RADIUS, assertNonNegative, assertPositive } from "../core";
import { calculateSchwarzschildRadius, SOLAR_MASS } from "./blackHole";
import { classifySpectralType } from "./stars";

/**
 * The lives of stars by mass (Star Garden, ROADMAP task 197). Rough scaling laws for main-sequence stars, in solar
 * units (M☉, L☉, R☉):
 *
 * - Brightness: L ≈ M^3.5 (the mass–luminosity relation).
 * - Lifetime: a star burns fuel in proportion to its mass at a rate set by its brightness, so
 *   t ≈ 10 Gyr · M / L = 10 Gyr · M^−2.5. A star 10 times the Sun's mass shines about 3000 times brighter and
 *   lives about 300 times shorter.
 * - Size: R ≈ M^0.8, and the surface temperature follows from L = R² (T/T☉)⁴: T ≈ 5772 K · M^0.475.
 * - After the main sequence it swells into a red giant (supergiant above 8 M☉) for about a tenth of its
 *   main-sequence life, then ends as a white dwarf (below 8 M☉), a neutron star after a supernova (8–25 M☉) or a
 *   black hole after a supernova (25 M☉ and above).
 *
 * These are approximations for teaching, accurate to a factor of about two between 0.3 and 40 M☉: the real exponents
 * change with mass (L ∝ M^~4 near the Sun, closer to M^~1 for the heaviest stars, which therefore live several
 * million years rather than the one million given here), the giant phase is shorter for heavy stars, and the mass
 * limits between the endings depend on spin, composition and mass loss.
 */

export const SUN_MAIN_SEQUENCE_YEARS = 1e10;
/** Length of the giant phase as a share of the main-sequence life. */
export const GIANT_SHARE = 0.1;
/** Smallest starting mass for a supernova, and for a black hole, M☉. */
export const SUPERNOVA_MASS = 8;
export const BLACK_HOLE_MASS = 25;
/** Typical remnant masses, M☉: a neutron star, and a stellar black hole (for its size only). */
export const NEUTRON_STAR_MASS = 1.4;
export const TYPICAL_BLACK_HOLE_MASS = 10;

export const calculateStarLuminosity = (mass: number): number => {
  assertPositive(mass, "mass");
  return mass ** 3.5;
};

export function calculateMainSequenceYears(mass: number): number {
  assertPositive(mass, "mass");
  return SUN_MAIN_SEQUENCE_YEARS * mass ** -2.5;
}

export const calculateStarRadius = (mass: number): number => {
  assertPositive(mass, "mass");
  return mass ** 0.8;
};

/** Surface temperature, K, from L = R² (T/T☉)⁴ with the scaling laws above. */
export function calculateStarTemperature(mass: number): number {
  const ratio = calculateStarLuminosity(mass) / calculateStarRadius(mass) ** 2;
  return SOLAR_EFFECTIVE_TEMPERATURE * ratio ** 0.25;
}

/** The colours a child can name, from the spectral class: O and B blue, A and F white, G yellow, K orange, M red. */
export type StarColour = "blue" | "white" | "yellow" | "orange" | "red";

export function starColourOf(temperatureKelvin: number): StarColour {
  const type = classifySpectralType(temperatureKelvin);
  if (type === "O" || type === "B") return "blue";
  if (type === "A" || type === "F") return "white";
  if (type === "G") return "yellow";
  return type === "K" ? "orange" : "red";
}

export type StarEnding = "white-dwarf" | "neutron-star" | "black-hole";

export function starEndingOf(mass: number): StarEnding {
  assertPositive(mass, "mass");
  if (mass < SUPERNOVA_MASS) return "white-dwarf";
  return mass < BLACK_HOLE_MASS ? "neutron-star" : "black-hole";
}

export type StarStage =
  | { readonly kind: "main-sequence"; readonly colour: StarColour; readonly luminosity: number; readonly radius: number; readonly temperature: number }
  | { readonly kind: "giant"; readonly supergiant: boolean }
  | { readonly kind: "remnant"; readonly ending: StarEnding };

/** What a star of a given starting mass is at an age (years). */
export function starStageAt(mass: number, ageYears: number): StarStage {
  assertPositive(mass, "mass");
  assertNonNegative(ageYears, "ageYears");
  const life = calculateMainSequenceYears(mass);
  if (ageYears < life) {
    const temperature = calculateStarTemperature(mass);
    return { kind: "main-sequence", colour: starColourOf(temperature), luminosity: calculateStarLuminosity(mass), radius: calculateStarRadius(mass), temperature };
  }
  if (ageYears < life * (1 + GIANT_SHARE)) return { kind: "giant", supergiant: mass >= SUPERNOVA_MASS };
  return { kind: "remnant", ending: starEndingOf(mass) };
}

/** Age (years) at which the star becomes its remnant. */
export const calculateStarDeathYears = (mass: number): number => calculateMainSequenceYears(mass) * (1 + GIANT_SHARE);

/**
 * White dwarf mass, M☉, from the starting mass (the initial–final mass relation of Kalirai et al. 2008,
 * M_f = 0.109 M_i + 0.394, measured for 1–7 M☉).
 */
export function calculateWhiteDwarfMass(mass: number): number {
  assertPositive(mass, "mass");
  return 0.109 * mass + 0.394;
}

/** Event-horizon radius (km) of a typical stellar black hole, for scale. */
export const typicalBlackHoleRadiusKm = (): number => calculateSchwarzschildRadius(TYPICAL_BLACK_HOLE_MASS * SOLAR_MASS) / 1000;

/** A main-sequence star's radius in km (R☉ = 695 700 km). */
export const starRadiusKm = (mass: number): number => (calculateStarRadius(mass) * SOLAR_RADIUS) / 1000;
