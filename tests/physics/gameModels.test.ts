import { describe, expect, it } from "vitest";
import { ATMOSPHERIC_PRESSURE, ELECTRON_MASS, MARS_GRAVITY, MUON_MASS, STANDARD_GRAVITY, VESTA_GRAVITY } from "../../src/physics/core";
import { calculateHolePull, gravitationalParameterOf } from "../../src/physics/astronomy/blackHoleFlight";
import { MOON_ORBIT_TILT_RADIANS, calculateMoonLatitude } from "../../src/physics/astronomy/eclipses";
import { calculateStarEnergy, planetPosition, stepProbe } from "../../src/physics/astronomy/gravityAssist";
import { calculateStarRadius } from "../../src/physics/astronomy/stellarLives";
import { solveHangingSeparation } from "../../src/physics/electromagnetism/electrostatics";
import { wireCity } from "../../src/physics/electromagnetism/streetLights";
import { calculateAirDensity, calculateFloatTemperature } from "../../src/physics/fluids/hotAir";
import { SODA_BOTTLE_ROCKET, advanceWaterRocket, createWaterRocket, stepWaterRocket } from "../../src/physics/fluids/waterRocket";
import { HOLE_RADIUS, surfaceAt, type GolfCourse } from "../../src/physics/mechanics/miniGolf";
import { advanceGlide, applyImpulse } from "../../src/physics/mechanics";
import { calculateGamowEnergyKeV, calculateTunnellingRateFactor } from "../../src/physics/nuclear/fusion";
import { classifyLightNucleus, elementSymbol } from "../../src/physics/nuclear/stability";
import { calculateCrownGlassIndex, calculatePrismDeviation } from "../../src/physics/optics/prism";
import { calculatePenumbraWidth, calculateShadowSize } from "../../src/physics/optics/shadows";
import { cellKey } from "../../src/physics/quantum/opticalGrid";
import { PAIR_THRESHOLD_GEV, chargeThirdsOf } from "../../src/physics/quantum/quarks";
import { CONDUCTORS } from "../../src/physics/thermodynamics/heatModes";
import { calculateJarFrequency, calculateWaterDepthForFrequency } from "../../src/physics/waves/airColumn";
import { SOUND_SPEED_20C } from "../../src/physics/waves/sound";
import { soundSpeedIn } from "../../src/physics/waves/underwaterSound";

/**
 * ROADMAP task 215: every physics function or constant an arcade game imports has a physics test of its
 * formula, units and limits (tests/quality/arcadeGames.test.ts checks that none is missed).
 */

describe("constants the games use", () => {
  it("are the published values in SI units", () => {
    expect(SOUND_SPEED_20C).toBe(343); // m/s, dry air at 20 °C
    expect(soundSpeedIn("air")).toBe(SOUND_SPEED_20C);
    expect(soundSpeedIn("water")).toBe(1500); // m/s, sea water
    expect(MARS_GRAVITY).toBeCloseTo(3.71, 2);
    expect(MARS_GRAVITY / STANDARD_GRAVITY).toBeCloseTo(0.378, 2);
    expect(VESTA_GRAVITY).toBeGreaterThan(0.2);
    expect(VESTA_GRAVITY).toBeLessThan(0.3);
    // The muon is about 207 electron masses.
    expect(MUON_MASS / ELECTRON_MASS).toBeCloseTo(206.77, 1);
    expect(MOON_ORBIT_TILT_RADIANS * (180 / Math.PI)).toBeCloseTo(5.145, 3);
    expect(HOLE_RADIUS * 2).toBeCloseTo(0.108, 3); // a regulation cup is 108 mm across
  });

  it("orders the conductors from best to worst, in W/(m·K)", () => {
    const k = CONDUCTORS.map((material) => material.conductivity);
    expect([...k].sort((a, b) => b - a)).toEqual(k);
    expect(CONDUCTORS.find((m) => m.id === "copper")!.conductivity).toBe(401);
    expect(CONDUCTORS.find((m) => m.id === "foam")!.conductivity).toBeLessThan(0.05);
  });

  it("needs more collision energy for heavier quark pairs, and gives quarks third charges", () => {
    expect(PAIR_THRESHOLD_GEV.u).toBeLessThan(PAIR_THRESHOLD_GEV.s);
    expect(PAIR_THRESHOLD_GEV.s).toBeLessThan(PAIR_THRESHOLD_GEV.c);
    expect(PAIR_THRESHOLD_GEV.c).toBeLessThan(PAIR_THRESHOLD_GEV.b);
    expect(chargeThirdsOf({ flavour: "u", anti: false })).toBe(2);
    expect(chargeThirdsOf({ flavour: "d", anti: false })).toBe(-1);
    expect(chargeThirdsOf({ flavour: "u", anti: true })).toBe(-2);
    // A proton (uud) has charge +1: 2 + 2 − 1 = 3 thirds.
    expect(chargeThirdsOf({ flavour: "u", anti: false }) * 2 + chargeThirdsOf({ flavour: "d", anti: false })).toBe(3);
  });
});

describe("impulse and gliding (Space Hockey)", () => {
  it("changes velocity by J/m and glides in a straight line", () => {
    const puck = applyImpulse({ x: 0, y: 0, vx: 0, vy: 0 }, 1, 0, 2);
    expect(puck.vx).toBe(0.5);
    // Twice the mass, half the change.
    expect(applyImpulse(puck, 1, 0, 4).vx).toBe(0.75);
    const later = advanceGlide({ ...puck, vy: -0.25 }, 2);
    expect(later).toMatchObject({ x: 1, y: -0.5, vx: 0.5, vy: -0.25 });
    // An equal push the other way stops it.
    expect(applyImpulse(puck, -1, 0, 2).vx).toBe(0);
    expect(() => applyImpulse(puck, 1, 0, 0)).toThrow(RangeError);
    expect(() => applyImpulse(puck, Number.NaN, 0, 1)).toThrow(RangeError);
    expect(() => advanceGlide(puck, 0)).toThrow(RangeError);
  });
});

describe("black hole pull (pseudo-Newtonian)", () => {
  const hole = { rs: 10, c: 3 };
  it("is GM/(r − r_s)² and grows without bound near the horizon", () => {
    expect(gravitationalParameterOf(hole)).toBe(45); // r_s c² / 2
    expect(calculateHolePull(hole, 20)).toBeCloseTo(45 / 100, 12);
    // Far away it matches Newton's GM/r².
    expect(calculateHolePull(hole, 1e6) / (45 / 1e12)).toBeCloseTo(1, 4);
    expect(calculateHolePull(hole, 10.01)).toBeGreaterThan(1e4);
    expect(() => calculateHolePull(hole, 10)).toThrow(RangeError);
    expect(() => calculateHolePull(hole, 5)).toThrow(RangeError);
  });
});

describe("the Moon's height above the ecliptic", () => {
  it("is zero at the nodes and the full 5.1° tilt halfway between", () => {
    expect(calculateMoonLatitude(0)).toBeCloseTo(0, 12);
    expect(calculateMoonLatitude(Math.PI)).toBeCloseTo(0, 12);
    expect(calculateMoonLatitude(Math.PI / 2)).toBeCloseTo(MOON_ORBIT_TILT_RADIANS, 12);
    expect(calculateMoonLatitude(-Math.PI / 2)).toBeCloseTo(-MOON_ORBIT_TILT_RADIANS, 12);
    expect(() => calculateMoonLatitude(Number.NaN)).toThrow(RangeError);
  });
});

describe("gravity assists", () => {
  const starMu = 1000;
  it("moves planets on circular orbits at the Kepler rate", () => {
    const planet = { mu: 1, orbitRadius: 10, phase: 0 };
    const period = 2 * Math.PI * Math.sqrt(10 ** 3 / starMu);
    expect(planetPosition(planet, starMu, 0)).toEqual({ x: 10, y: 0 });
    const half = planetPosition(planet, starMu, period / 2);
    expect(half.x).toBeCloseTo(-10, 9);
    expect(Math.hypot(half.x, half.y)).toBeCloseTo(10, 12);
  });

  it("keeps the star-only energy v²/2 − μ/r constant when there are no planets", () => {
    let probe = { x: 10, y: 0, vx: 0, vy: Math.sqrt(starMu / 10) * 1.2, t: 0 };
    const start = calculateStarEnergy(probe, starMu);
    expect(start).toBeCloseTo(0.5 * 1.44 * 100 - 100, 9);
    for (let i = 0; i < 2000; i += 1) probe = stepProbe(probe, 0.001, starMu, []);
    expect(calculateStarEnergy(probe, starMu)).toBeCloseTo(start, 6);
  });
});

describe("star sizes", () => {
  it("scale as R ∝ M^0.8 in solar units", () => {
    expect(calculateStarRadius(1)).toBe(1);
    expect(calculateStarRadius(10)).toBeCloseTo(10 ** 0.8, 12);
    expect(calculateStarRadius(0.5)).toBeLessThan(1);
    expect(() => calculateStarRadius(0)).toThrow(RangeError);
  });
});

describe("hanging charged balloons", () => {
  it("balance the Coulomb push against gravity: tanθ = F/mg with d = 2L sinθ", () => {
    const q = 2e-7;
    const d = solveHangingSeparation(q, q, 0.005, 0.5);
    const theta = Math.asin(d / 2 / 0.5);
    const force = (8.9875517923e9 * q * q) / (d * d);
    expect(Math.tan(theta)).toBeCloseTo(force / (0.005 * STANDARD_GRAVITY), 6);
    // Unlike or zero charges do not push apart.
    expect(solveHangingSeparation(q, -q, 0.005, 0.5)).toBe(0);
    expect(solveHangingSeparation(0, q, 0.005, 0.5)).toBe(0);
    // More charge, wider apart, but never more than the two strings' length.
    expect(solveHangingSeparation(2 * q, 2 * q, 0.005, 0.5)).toBeGreaterThan(d);
    expect(solveHangingSeparation(1, 1, 0.005, 0.5)).toBeLessThanOrEqual(1);
    expect(() => solveHangingSeparation(q, q, 0, 0.5)).toThrow(RangeError);
  });
});

describe("street lights in series and parallel", () => {
  it("gives each street I = V/(nR) and adds the street currents", () => {
    const city = wireCity(12, 6, 4, 2);
    expect(city.streets).toHaveLength(2);
    expect(city.streets[0]!.currentAmperes).toBeCloseTo(1, 12);
    expect(city.streets[0]!.bulbPowerWatts).toBeCloseTo(6, 12); // I²R
    expect(city.totalCurrentAmperes).toBeCloseTo(2, 12);
    // The last street takes what is left.
    expect(wireCity(12, 6, 5, 2).streets.map((street) => street.bulbs)).toEqual([2, 2, 1]);
    expect(() => wireCity(12, 6, 1.5, 1)).toThrow(RangeError);
    expect(() => wireCity(0, 6, 2, 1)).toThrow(RangeError);
  });
});

describe("hot air", () => {
  it("uses the ideal gas density ρ = pM/(RT), and finds the floating temperature", () => {
    expect(calculateAirDensity(288.15)).toBeCloseTo(1.225, 2);
    expect(calculateAirDensity(288.15, ATMOSPHERIC_PRESSURE / 2)).toBeCloseTo(calculateAirDensity(288.15) / 2, 9);
    const inside = calculateFloatTemperature(2800, 400, 288.15);
    // At that temperature the lift equals the load.
    expect(2800 * (calculateAirDensity(288.15) - calculateAirDensity(inside))).toBeCloseTo(400, 6);
    expect(inside).toBeGreaterThan(288.15);
    expect(() => calculateFloatTemperature(1, 100, 288.15)).toThrow(RangeError);
  });
});

describe("water rocket stepping", () => {
  it("gives the same flight in one big advance as in many small steps, and stays on the ground after landing", () => {
    const launch = { waterVolume: 0.0006, pressure: ATMOSPHERIC_PRESSURE + 4e5, angle: Math.PI / 4 };
    const start = createWaterRocket(SODA_BOTTLE_ROCKET, launch);
    const once = advanceWaterRocket(SODA_BOTTLE_ROCKET, launch, start, 0.5);
    let many = start;
    for (let i = 0; i < 50; i += 1) many = advanceWaterRocket(SODA_BOTTLE_ROCKET, launch, many, 0.01);
    expect(once.time).toBeCloseTo(0.5, 9);
    expect(once.x).toBeCloseTo(many.x, 3);
    expect(once.y).toBeCloseTo(many.y, 3);
    expect(once.phase).toBe("coast");
    const landed = advanceWaterRocket(SODA_BOTTLE_ROCKET, launch, once, 30);
    expect(landed.phase).toBe("landed");
    expect(advanceWaterRocket(SODA_BOTTLE_ROCKET, launch, landed, 1)).toEqual(landed);
    expect(stepWaterRocket).toBeTypeOf("function");
  });
});

describe("mini golf surfaces", () => {
  it("reports the last zone covering a point, else green", () => {
    const course: GolfCourse = {
      walls: [],
      zones: [
        { surface: "sand", x0: 0, y0: 0, x1: 2, y1: 2 },
        { surface: "water", x0: 1, y0: 1, x1: 3, y1: 3 },
      ],
      terrain: [],
      obstacles: [],
      hole: { x: 5, y: 5 },
      gravity: STANDARD_GRAVITY,
    };
    expect(surfaceAt(course, 0.5, 0.5)).toBe("sand");
    expect(surfaceAt(course, 1.5, 1.5)).toBe("water");
    expect(surfaceAt(course, 4, 4)).toBe("green");
  });
});

describe("fusion tunnelling", () => {
  it("gives the proton–proton Gamow energy of about 493 keV and a rate that rises steeply (about T⁴) with temperature", () => {
    expect(calculateGamowEnergyKeV(1, 1, 0.5)).toBeCloseTo(493, -1);
    // E_G grows with the square of the charge product.
    expect(calculateGamowEnergyKeV(2, 2, 0.5) / calculateGamowEnergyKeV(1, 1, 0.5)).toBeCloseTo(16, 9);
    const eg = calculateGamowEnergyKeV(1, 1, 0.5);
    const sun = calculateTunnellingRateFactor(eg, 1.57e7);
    // Near the Sun's core the p–p rate goes roughly as T⁴: (2.0 / 1.57)⁴ ≈ 2.6.
    expect(calculateTunnellingRateFactor(eg, 2e7) / sun).toBeGreaterThan(2.2);
    expect(calculateTunnellingRateFactor(eg, 2e7) / sun).toBeLessThan(2.9);
    expect(() => calculateGamowEnergyKeV(0, 1, 0.5)).toThrow(RangeError);
    expect(() => calculateTunnellingRateFactor(0, 1e7)).toThrow(RangeError);
  });
});

describe("light nuclei", () => {
  it("knows the stable ones and which way the others decay", () => {
    expect(classifyLightNucleus(6, 6)).toBe("stable"); // carbon-12
    expect(classifyLightNucleus(6, 8)).toBe("beta-minus"); // carbon-14, too many neutrons
    expect(classifyLightNucleus(6, 5)).toBe("beta-plus"); // carbon-11, too few
    expect(classifyLightNucleus(4, 4)).toBe("falls-apart"); // beryllium-8 splits into two alphas
    expect(elementSymbol(1)).toBe("H");
    expect(elementSymbol(12)).toBe("Mg");
    expect(() => classifyLightNucleus(13, 13)).toThrow(RangeError);
    expect(() => classifyLightNucleus(1.5, 1)).toThrow(RangeError);
  });
});

describe("prisms", () => {
  it("bends blue more than red (Cauchy) and totally reflects steep rays", () => {
    expect(calculateCrownGlassIndex(589)).toBeCloseTo(1.5167, 3); // sodium D line
    expect(calculateCrownGlassIndex(450)).toBeGreaterThan(calculateCrownGlassIndex(650));
    const red = calculatePrismDeviation(50, 60, calculateCrownGlassIndex(650))!;
    const blue = calculatePrismDeviation(50, 60, calculateCrownGlassIndex(450))!;
    expect(blue).toBeGreaterThan(red);
    // Snell's law at both faces, checked by hand for n = 1.5, 60° apex, 50° in.
    const theta2 = Math.asin(Math.sin((50 * Math.PI) / 180) / 1.5);
    const out = Math.asin(1.5 * Math.sin(Math.PI / 3 - theta2));
    expect(calculatePrismDeviation(50, 60, 1.5)!).toBeCloseTo(50 + (out * 180) / Math.PI - 60, 9);
    expect(calculatePrismDeviation(10, 60, 1.5)).toBeNull();
    expect(() => calculateCrownGlassIndex(0)).toThrow(RangeError);
  });
});

describe("shadows", () => {
  it("scale by similar triangles, with a penumbra from a wide lamp", () => {
    expect(calculateShadowSize(0.1, 1, 3)).toBeCloseTo(0.3, 12);
    expect(calculatePenumbraWidth(0.05, 1, 3)).toBeCloseTo(0.1, 12); // w (D − a)/a
    expect(calculatePenumbraWidth(0, 1, 3)).toBe(0); // a point lamp gives sharp shadows
    expect(() => calculateShadowSize(0.1, 3, 3)).toThrow(RangeError);
  });
});

describe("singing jars (quarter-wave air column)", () => {
  it("gives f = v / 4(L + 0.6r) and the water depth that tunes it", () => {
    const f = calculateJarFrequency(0.2, 0.05, 0.03, 343);
    expect(f).toBeCloseTo(343 / (4 * (0.15 + 0.018)), 9);
    expect(calculateWaterDepthForFrequency(0.2, 0.03, 343, f)).toBeCloseTo(0.05, 9);
    // More water, shorter air column, higher note.
    expect(calculateJarFrequency(0.2, 0.1, 0.03, 343)).toBeGreaterThan(f);
    expect(() => calculateWaterDepthForFrequency(0.2, 0.03, 343, 0)).toThrow(RangeError);
  });
});

describe("optical grid keys", () => {
  it("names a cell by column and row", () => {
    expect(cellKey(3, 1)).toBe("3,1");
    expect(cellKey(0, 0)).not.toBe(cellKey(0, 1));
  });
});
