import { LATENT_HEAT_FUSION_WATER, assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * Heat budget of a block of melting ice outdoors (an ice sculpture or snow castle).
 *
 * The ice is at its melting point, 0 °C, so every joule it gains melts ice instead of warming it:
 * dm/dt = −P / L_f. Heat arrives by the three routes:
 *
 * - radiation: sunlight G on the sunlit area, of which the fraction α (absorptivity) is absorbed, minus whatever a
 *   shade blocks: P_sun = (1 − shade) α G A_sun;
 * - convection: air at T_air blowing at speed v over the sides: P_air = h A_air (T_air − 0 °C), with the classic
 *   McAdams correlation h = 5.7 + 3.8 v W/(m²·K) for air over a flat surface (v up to about 5 m/s);
 * - conduction: warm ground through a floor layer of conductivity k and thickness d: P_ground = k A_floor ΔT / d.
 *
 * The sunshine through a clear day follows G(t) = G_peak sin(π t / day) between sunrise and sunset.
 *
 * Limitations: steady heat flows at each moment, uniform ice at exactly 0 °C (it never cools below, so a net heat
 * loss freezes nothing back), no long-wave radiation to the sky, no evaporation or sublimation, and meltwater
 * drains away at once.
 */

export interface IceExposure {
  /** Sunlight on a surface facing the Sun, W/m². */
  readonly irradiance: number;
  /** Fraction of the sunshine blocked by a shade, 0–1. */
  readonly shade: number;
  /** Fraction of the sunshine that reaches the ice and is absorbed, 0–1. */
  readonly absorptivity: number;
  readonly sunlitArea: number;
  readonly airCelsius: number;
  /** Air speed over the ice, m/s. */
  readonly airSpeed: number;
  readonly airArea: number;
  readonly groundCelsius: number;
  /** Conductivity of the floor layer, W/(m·K). */
  readonly floorConductivity: number;
  /** Thickness of the floor layer, m. */
  readonly floorThickness: number;
  readonly floorArea: number;
}

export interface IceHeatGain {
  readonly sun: number;
  readonly air: number;
  readonly ground: number;
  readonly total: number;
}

const assertFraction = (value: number, name: string) => {
  if (!(value >= 0 && value <= 1)) throw new RangeError(`${name} must be between 0 and 1.`);
};

/** McAdams' convective heat-transfer coefficient for air at speed v (m/s) over a flat surface, W/(m²·K). */
export function calculateAirConvectionCoefficient(airSpeed: number): number {
  assertNonNegative(airSpeed, "airSpeed");
  return 5.7 + 3.8 * airSpeed;
}

/** Sunshine at a moment of a clear day: G_peak sin(π f), with f the fraction of the day since sunrise. */
export function calculateDaySunshine(peakIrradiance: number, dayFraction: number): number {
  assertNonNegative(peakIrradiance, "peakIrradiance");
  assertFiniteNumber(dayFraction, "dayFraction");
  if (dayFraction <= 0 || dayFraction >= 1) return 0;
  return peakIrradiance * Math.sin(Math.PI * dayFraction);
}

/** Heat flowing into ice at 0 °C by each route, W (negative when that route cools it). */
export function calculateIceHeatGain(exposure: IceExposure): IceHeatGain {
  assertNonNegative(exposure.irradiance, "irradiance");
  assertFraction(exposure.shade, "shade");
  assertFraction(exposure.absorptivity, "absorptivity");
  assertNonNegative(exposure.sunlitArea, "sunlitArea");
  assertNonNegative(exposure.airArea, "airArea");
  assertNonNegative(exposure.floorArea, "floorArea");
  assertPositive(exposure.floorConductivity, "floorConductivity");
  assertPositive(exposure.floorThickness, "floorThickness");
  assertFiniteNumber(exposure.airCelsius, "airCelsius");
  assertFiniteNumber(exposure.groundCelsius, "groundCelsius");
  const sun = (1 - exposure.shade) * exposure.absorptivity * exposure.irradiance * exposure.sunlitArea;
  const air = calculateAirConvectionCoefficient(exposure.airSpeed) * exposure.airArea * exposure.airCelsius;
  const ground = (exposure.floorConductivity * exposure.floorArea * exposure.groundCelsius) / exposure.floorThickness;
  return { sun, air, ground, total: sun + air + ground };
}

/** Ice melted per second by a net heat gain, kg/s (zero when the ice is losing heat). */
export function calculateMeltRate(heatGainWatts: number): number {
  assertFiniteNumber(heatGainWatts, "heatGainWatts");
  return Math.max(0, heatGainWatts) / LATENT_HEAT_FUSION_WATER;
}
