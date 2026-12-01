import { assertFiniteNumber, assertNonNegative, assertPositive } from "../core";

/**
 * Colour as the eye sees it: three kinds of cone cell and additive and subtractive mixing.
 *
 * A light is a spectrum: its power at each wavelength from 380 to 720 nm, sampled every 5 nm (arbitrary
 * power units; only ratios matter). The eye does not see the spectrum. Each of the three kinds of cone
 * (L, M and S, most sensitive to long, medium and short wavelengths) adds up the light it absorbs into one
 * signal, and the colour we see depends only on those three signals. So two very different spectra look
 * exactly the same if they give the same three signals (they are "metamers"): a red and a green lamp
 * together look yellow although no yellow light is present.
 *
 * - Additive mixing: spectra of several lamps on the same spot add, so the cone signals add.
 * - Subtractive mixing: a colour filter (a theatre gel) passes a fraction T(λ) of each wavelength, and
 *   filters stacked in one beam multiply.
 *
 * Model and limitations:
 * - Each cone sensitivity is an asymmetric Gaussian with its peak at the real wavelength (L 566 nm, M 541 nm,
 *   S 442 nm, close to the Stockman–Sharpe 2° fundamentals) and widths chosen to match their shape roughly.
 *   They are not the measured curves, so the numbers are good for a game and for comparing mixes, not for
 *   colorimetry.
 * - Signals are scaled so that an equal-energy white (the same power at every wavelength) gives 1, 1, 1.
 * - No adaptation, no colour constancy and no brightness non-linearity: two lights match when all three
 *   signals match.
 */

export const SPECTRUM_START_NM = 380;
export const SPECTRUM_END_NM = 720;
export const SPECTRUM_STEP_NM = 5;

/** The wavelengths every spectrum is sampled at, nm. */
export const SPECTRUM_WAVELENGTHS: readonly number[] = Object.freeze(
  Array.from({ length: (SPECTRUM_END_NM - SPECTRUM_START_NM) / SPECTRUM_STEP_NM + 1 }, (_, index) => SPECTRUM_START_NM + index * SPECTRUM_STEP_NM),
);

/** Power at each of SPECTRUM_WAVELENGTHS. */
export type Spectrum = readonly number[];

export type Cone = "L" | "M" | "S";
export const CONES: readonly Cone[] = Object.freeze(["L", "M", "S"]);

/** Cone signals [L, M, S]. */
export type ConeSignals = readonly [number, number, number];

/** Peak wavelength and the Gaussian widths below and above the peak, nm. */
export const CONE_SHAPES: Readonly<Record<Cone, { readonly peakNm: number; readonly widthBelowNm: number; readonly widthAboveNm: number }>> = Object.freeze({
  L: { peakNm: 566, widthBelowNm: 50, widthAboveNm: 40 },
  M: { peakNm: 541, widthBelowNm: 45, widthAboveNm: 38 },
  S: { peakNm: 442, widthBelowNm: 22, widthAboveNm: 28 },
});

/** Relative sensitivity (peak 1) of one kind of cone at a wavelength. */
export function coneSensitivity(cone: Cone, wavelengthNm: number): number {
  assertFiniteNumber(wavelengthNm, "wavelengthNm");
  const shape = CONE_SHAPES[cone];
  const width = wavelengthNm < shape.peakNm ? shape.widthBelowNm : shape.widthAboveNm;
  return Math.exp(-0.5 * ((wavelengthNm - shape.peakNm) / width) ** 2);
}

const SENSITIVITY_TABLE: Readonly<Record<Cone, readonly number[]>> = Object.freeze({
  L: SPECTRUM_WAVELENGTHS.map((wavelength) => coneSensitivity("L", wavelength)),
  M: SPECTRUM_WAVELENGTHS.map((wavelength) => coneSensitivity("M", wavelength)),
  S: SPECTRUM_WAVELENGTHS.map((wavelength) => coneSensitivity("S", wavelength)),
});

/** Sum of each cone's sensitivity over the grid: the signal of an equal-energy white of power 1. */
const WHITE_SIGNAL: Readonly<Record<Cone, number>> = Object.freeze({
  L: SENSITIVITY_TABLE.L.reduce((sum, value) => sum + value, 0),
  M: SENSITIVITY_TABLE.M.reduce((sum, value) => sum + value, 0),
  S: SENSITIVITY_TABLE.S.reduce((sum, value) => sum + value, 0),
});

function assertSpectrum(spectrum: Spectrum, name: string): void {
  if (spectrum.length !== SPECTRUM_WAVELENGTHS.length) {
    throw new RangeError(`${name} must have ${SPECTRUM_WAVELENGTHS.length} samples (380–720 nm every 5 nm).`);
  }
  spectrum.forEach((value, index) => assertNonNegative(value, `${name}[${index}]`));
}

/** A spectrum from a function of wavelength. */
export function spectrumFrom(power: (wavelengthNm: number) => number): Spectrum {
  return Object.freeze(SPECTRUM_WAVELENGTHS.map((wavelength) => power(wavelength)));
}

/** Equal power at every wavelength. */
export const EQUAL_ENERGY_WHITE: Spectrum = spectrumFrom(() => 1);

/** A coloured lamp such as an LED: a Gaussian band of light with peak power 1. */
export function lampSpectrum(peakNm: number, widthNm: number): Spectrum {
  assertFiniteNumber(peakNm, "peakNm");
  assertPositive(widthNm, "widthNm");
  return spectrumFrom((wavelength) => Math.exp(-0.5 * ((wavelength - peakNm) / widthNm) ** 2));
}

/** The three cone signals for a spectrum; equal-energy white of power 1 gives [1, 1, 1]. */
export function calculateConeSignals(spectrum: Spectrum): ConeSignals {
  assertSpectrum(spectrum, "spectrum");
  const signal = (cone: Cone) => SENSITIVITY_TABLE[cone].reduce((sum, sensitivity, index) => sum + sensitivity * (spectrum[index] as number), 0) / WHITE_SIGNAL[cone];
  return [signal("L"), signal("M"), signal("S")];
}

/** Additive mixing: lamps shining on the same spot, each at its own brightness. */
export function addLights(lights: readonly { readonly spectrum: Spectrum; readonly brightness: number }[]): Spectrum {
  lights.forEach((light, index) => {
    assertSpectrum(light.spectrum, `lights[${index}].spectrum`);
    assertNonNegative(light.brightness, `lights[${index}].brightness`);
  });
  return Object.freeze(SPECTRUM_WAVELENGTHS.map((_, index) => lights.reduce((sum, light) => sum + light.brightness * (light.spectrum[index] as number), 0)));
}

/** Transmission (0–1) of a filter at each wavelength. */
export type Transmission = readonly number[];

/**
 * A filter edge: passes wavelengths above `edgeNm` (`passes: "longer"`) or below it (`"shorter"`), with a smooth
 * logistic edge `softnessNm` wide. Real gels are like this: no filter has a perfectly sharp cut.
 */
export function edgeFilter(edgeNm: number, passes: "longer" | "shorter", softnessNm = 8): Transmission {
  assertFiniteNumber(edgeNm, "edgeNm");
  assertPositive(softnessNm, "softnessNm");
  const sign = passes === "longer" ? 1 : -1;
  return spectrumFrom((wavelength) => 1 / (1 + Math.exp((-sign * (wavelength - edgeNm)) / softnessNm)));
}

/** A notch filter: blocks the band between `fromNm` and `toNm` and passes both sides. */
export function notchFilter(fromNm: number, toNm: number, softnessNm = 8): Transmission {
  if (!(toNm > fromNm)) {
    throw new RangeError("toNm must be larger than fromNm.");
  }
  const below = edgeFilter(fromNm, "shorter", softnessNm);
  const above = edgeFilter(toNm, "longer", softnessNm);
  return Object.freeze(below.map((value, index) => Math.min(1, value + (above[index] as number))));
}

/** Subtractive mixing: light through filters stacked in one beam (transmissions multiply). */
export function applyFilters(spectrum: Spectrum, filters: readonly Transmission[]): Spectrum {
  assertSpectrum(spectrum, "spectrum");
  filters.forEach((filter, index) => {
    assertSpectrum(filter, `filters[${index}]`);
    if (filter.some((value) => value > 1)) throw new RangeError("A filter cannot pass more than all of the light.");
  });
  return Object.freeze(spectrum.map((power, index) => filters.reduce((product, filter) => product * (filter[index] as number), power)));
}

/**
 * How different two colours look: the length of the difference of the cone signals, divided by the length of
 * the target's signals. 0 is an exact match; brightness differences count as well as hue.
 */
export function calculateColourDifference(seen: ConeSignals, target: ConeSignals): number {
  const size = Math.hypot(...target);
  if (!(size > 0)) {
    throw new RangeError("The target colour must not be black.");
  }
  return Math.hypot(seen[0] - target[0], seen[1] - target[1], seen[2] - target[2]) / size;
}

/**
 * Brightnesses of three lamps that give the target's cone signals: solves the 3 × 3 linear system. A negative
 * result means the target lies outside what those lamps can make (out of gamut). This is also how a screen
 * shows a colour: it finds the mix of its red, green and blue that looks the same.
 */
export function solveLampMix(lamps: readonly [Spectrum, Spectrum, Spectrum], target: ConeSignals): [number, number, number] {
  const columns = lamps.map((lamp) => calculateConeSignals(lamp));
  const matrix: number[][] = [0, 1, 2].map((row) => [...columns.map((column) => column[row] as number), target[row] as number]);
  const at = (row: number, column: number): number => (matrix[row] as number[])[column] as number;
  for (let column = 0; column < 3; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 3; row += 1) {
      if (Math.abs(at(row, column)) > Math.abs(at(pivot, column))) pivot = row;
    }
    if (Math.abs(at(pivot, column)) < 1e-12) {
      throw new RangeError("These lamps do not give three independent cone signals.");
    }
    const pivotRow = matrix[pivot] as number[];
    matrix[pivot] = matrix[column] as number[];
    matrix[column] = pivotRow;
    for (let row = 0; row < 3; row += 1) {
      if (row === column) continue;
      const factor = at(row, column) / at(column, column);
      const current = matrix[row] as number[];
      matrix[row] = current.map((value, k) => value - factor * (pivotRow[k] as number));
    }
  }
  return [at(0, 3) / at(0, 0), at(1, 3) / at(1, 1), at(2, 3) / at(2, 2)];
}
