import { describe, expect, it } from "vitest";
import {
  EQUAL_ENERGY_WHITE,
  SPECTRUM_WAVELENGTHS,
  addLights,
  applyFilters,
  calculateApparentAngle,
  calculateBlurAngle,
  calculateColourDifference,
  calculateConeSignals,
  calculateExitPupil,
  calculateEyepieceVergence,
  calculateFocusSeparation,
  calculateImageCountFormula,
  calculateObjectiveImageDistance,
  calculateRelativeSurfaceBrightness,
  calculateTelescopeMagnification,
  calculateViewDefocus,
  coneSensitivity,
  countCopies,
  edgeFilter,
  findMirrorImages,
  isInsideWedge,
  isSeamlessPattern,
  lampSpectrum,
  notchFilter,
  solveLampMix,
  spectrumFrom,
  transformByImage,
} from "../../src/physics/optics";

const degrees = (value: number) => (value * Math.PI) / 180;

describe("colour vision (cones, additive and subtractive mixing)", () => {
  it("each cone peaks at its real wavelength, and equal-energy white gives 1, 1, 1", () => {
    expect(coneSensitivity("L", 566)).toBe(1);
    expect(coneSensitivity("M", 541)).toBe(1);
    expect(coneSensitivity("S", 442)).toBe(1);
    expect(coneSensitivity("S", 650)).toBeLessThan(1e-6);
    calculateConeSignals(EQUAL_ENERGY_WHITE).forEach((signal) => expect(signal).toBeCloseTo(1, 12));
    expect(SPECTRUM_WAVELENGTHS[0]).toBe(380);
    expect(SPECTRUM_WAVELENGTHS.at(-1)).toBe(720);
  });

  it("lights add: the signals of a mix are the sum of the signals of its lamps", () => {
    const red = lampSpectrum(625, 10);
    const green = lampSpectrum(528, 15);
    const mix = calculateConeSignals(addLights([{ spectrum: red, brightness: 0.7 }, { spectrum: green, brightness: 0.3 }]));
    const parts = [calculateConeSignals(red), calculateConeSignals(green)];
    mix.forEach((value, cone) => expect(value).toBeCloseTo(0.7 * parts[0]![cone]! + 0.3 * parts[1]![cone]!, 12));
  });

  it("red and green light look like yellow light: a narrow 580 nm light is matched by red + green with almost no blue", () => {
    const lamps = [lampSpectrum(625, 10), lampSpectrum(528, 15), lampSpectrum(455, 10)] as const;
    const yellow = calculateConeSignals(lampSpectrum(580, 3));
    const [red, green, blue] = solveLampMix(lamps, yellow);
    expect(red).toBeGreaterThan(0);
    expect(green).toBeGreaterThan(0);
    expect(Math.abs(blue)).toBeLessThan(0.05 * (red + green));
    // Pure spectral yellow lies just outside what the lamps can make (blue would have to be slightly negative),
    // but red and green alone come within a few percent: the cones can hardly tell the two spectra apart.
    const metamer = calculateConeSignals(addLights([{ spectrum: lamps[0], brightness: red }, { spectrum: lamps[1], brightness: green }]));
    expect(calculateColourDifference(metamer, yellow)).toBeLessThan(0.03);
  });

  it("filters multiply: a yellow and a cyan gel together pass only the green band", () => {
    const yellow = edgeFilter(500, "longer");
    const cyan = edgeFilter(585, "shorter");
    const both = applyFilters(EQUAL_ENERGY_WHITE, [yellow, cyan]);
    const at = (nm: number) => both[SPECTRUM_WAVELENGTHS.indexOf(nm)]!;
    expect(at(540)).toBeGreaterThan(0.9);
    expect(at(440)).toBeLessThan(0.001);
    expect(at(660)).toBeLessThan(0.001);
    const magenta = notchFilter(495, 590);
    expect(magenta[SPECTRUM_WAVELENGTHS.indexOf(540)]).toBeLessThan(0.01);
    expect(magenta[SPECTRUM_WAVELENGTHS.indexOf(440)]).toBeGreaterThan(0.99);
    expect(magenta[SPECTRUM_WAVELENGTHS.indexOf(660)]).toBeGreaterThan(0.99);
  });

  it("measures colour differences relative to the target and rejects bad input", () => {
    const signals = calculateConeSignals(lampSpectrum(600, 20));
    expect(calculateColourDifference(signals, signals)).toBe(0);
    expect(calculateColourDifference([0, 0, 0], signals)).toBeCloseTo(1, 12);
    expect(() => calculateColourDifference(signals, [0, 0, 0])).toThrow(RangeError);
    expect(() => calculateConeSignals([1, 2, 3])).toThrow(RangeError);
    expect(() => applyFilters(EQUAL_ENERGY_WHITE, [spectrumFrom(() => 1.5)])).toThrow(RangeError);
    expect(() => addLights([{ spectrum: EQUAL_ENERGY_WHITE, brightness: -1 }])).toThrow(RangeError);
    expect(() => notchFilter(600, 500)).toThrow(RangeError);
  });
});

describe("Keplerian telescope", () => {
  const setup = { objectiveFocalLength: 1, eyepieceFocalLength: 0.025, aperture: 0.06 };
  const eye = { pupil: 0.006, accommodation: 1 };

  it("focuses far objects with the lenses f_o + f_e apart and magnifies f_o / f_e", () => {
    expect(calculateFocusSeparation(setup, Number.POSITIVE_INFINITY)).toBeCloseTo(1.025, 12);
    expect(calculateTelescopeMagnification(setup)).toBeCloseTo(40, 12);
    expect(calculateExitPupil(setup)).toBeCloseTo(0.0015, 12);
    expect(calculateApparentAngle(setup, degrees(0.06))).toBeCloseTo(degrees(2.4), 12);
  });

  it("needs the eyepiece farther out for near objects, as the lens equation says", () => {
    const imageDistance = calculateObjectiveImageDistance(1, 25);
    expect(1 / imageDistance + 1 / 25).toBeCloseTo(1, 12);
    expect(calculateFocusSeparation(setup, 25)).toBeCloseTo(imageDistance + 0.025, 12);
    expect(calculateFocusSeparation(setup, 25) - calculateFocusSeparation(setup, Number.POSITIVE_INFINITY)).toBeCloseTo(1 / 24, 12);
    expect(calculateTelescopeMagnification(setup, 25)).toBeCloseTo(imageDistance / 0.025, 12);
    expect(() => calculateObjectiveImageDistance(1, 0.8)).toThrow(RangeError);
  });

  it("sends parallel light at focus; too far out converges (blurry), slightly in diverges (the eye can cope)", () => {
    const focus = calculateFocusSeparation(setup, Number.POSITIVE_INFINITY);
    expect(calculateEyepieceVergence(setup, Number.POSITIVE_INFINITY, focus)).toBeCloseTo(0, 9);
    expect(calculateBlurAngle(setup, eye, Number.POSITIVE_INFINITY, focus)).toBeCloseTo(0, 9);
    const out = calculateEyepieceVergence(setup, Number.POSITIVE_INFINITY, focus + 0.002);
    expect(out).toBeGreaterThan(0);
    expect(calculateViewDefocus(out, eye)).toBeCloseTo(out, 12);
    const slightlyIn = calculateEyepieceVergence(setup, Number.POSITIVE_INFINITY, focus - 0.0005);
    expect(slightlyIn).toBeLessThan(0);
    expect(slightlyIn).toBeGreaterThan(-1);
    expect(calculateViewDefocus(slightlyIn, eye)).toBe(0);
    expect(calculateViewDefocus(-3, eye)).toBe(2);
    // Blur = defocus × beam width (the 1.5 mm exit pupil, smaller than the eye's pupil).
    expect(calculateBlurAngle(setup, eye, Number.POSITIVE_INFINITY, focus + 0.002)).toBeCloseTo(out * 0.0015, 12);
  });

  it("dims extended objects as (exit pupil / eye pupil)², never brighter than the naked eye", () => {
    expect(calculateRelativeSurfaceBrightness(setup, eye)).toBeCloseTo(0.0625, 12);
    expect(calculateRelativeSurfaceBrightness({ ...setup, eyepieceFocalLength: 0.2 }, eye)).toBe(1);
    expect(() => calculateExitPupil({ ...setup, aperture: 0 })).toThrow(RangeError);
  });
});

describe("kaleidoscope (images in two hinged mirrors)", () => {
  const onBisector = (angle: number) => ({ x: 100 * Math.cos(angle / 2), y: 100 * Math.sin(angle / 2) });
  const offBisector = (angle: number) => ({ x: 100 * Math.cos(angle / 3), y: 100 * Math.sin(angle / 3) });

  it("gives 360°/θ − 1 images whenever 360°/θ is whole and even, wherever the object is", () => {
    for (const angle of [180, 90, 60, 45, 36, 30, 20]) {
      const n = 360 / angle;
      expect(calculateImageCountFormula(degrees(angle))).toBe(n - 1);
      for (const point of [onBisector(degrees(angle)), offBisector(degrees(angle))]) {
        if (n % 2 === 0 || angle === 180) {
          expect(countCopies(point, degrees(angle)), `${angle}°`).toBe(n);
          expect(isSeamlessPattern(point, degrees(angle))).toBe(true);
        }
      }
    }
  });

  it("for odd 360°/θ, the pattern closes only when the object is on the bisector", () => {
    for (const angle of [120, 72, 40]) {
      const n = 360 / angle;
      expect(countCopies(onBisector(degrees(angle)), degrees(angle))).toBe(n);
      expect(isSeamlessPattern(onBisector(degrees(angle)), degrees(angle))).toBe(true);
      expect(countCopies(offBisector(degrees(angle)), degrees(angle))).toBe(n + 1);
      expect(isSeamlessPattern(offBisector(degrees(angle)), degrees(angle))).toBe(false);
    }
  });

  it("angles that don't divide 360° never close, and the count depends on where the object is", () => {
    expect(calculateImageCountFormula(degrees(50))).toBeNull();
    expect(isSeamlessPattern(onBisector(degrees(50)), degrees(50))).toBe(false);
    expect(new Set([countCopies(onBisector(degrees(50)), degrees(50)), countCopies(offBisector(degrees(50)), degrees(50))]).size).toBe(2);
  });

  it("each image is a true reflection: same distance from the hinge, flipped for an odd number of reflections", () => {
    const point = offBisector(degrees(45));
    for (const image of findMirrorImages(point, degrees(45))) {
      expect(Math.hypot(image.point.x, image.point.y)).toBeCloseTo(100, 9);
      expect(image.flipped).toBe(image.reflections % 2 === 1);
      const again = transformByImage(image, point);
      expect(again.x).toBeCloseTo(image.point.x, 9);
      expect(again.y).toBeCloseTo(image.point.y, 9);
    }
    // One mirror's image of (x, y) is (x, −y): the law of reflection.
    const first = findMirrorImages({ x: 30, y: 40 }, degrees(90)).find((image) => image.sequence === "1")!;
    expect(first.point.x).toBeCloseTo(30, 12);
    expect(first.point.y).toBeCloseTo(-40, 12);
  });

  it("rejects objects outside the wedge and impossible angles", () => {
    expect(isInsideWedge({ x: 1, y: -1 }, degrees(90))).toBe(false);
    expect(() => findMirrorImages({ x: 1, y: -1 }, degrees(90))).toThrow(RangeError);
    expect(() => findMirrorImages({ x: 1, y: 1 }, degrees(200))).toThrow(RangeError);
    expect(() => findMirrorImages({ x: 1, y: 1 }, 0)).toThrow(RangeError);
  });
});
