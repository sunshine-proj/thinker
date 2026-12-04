import { describe, expect, it } from "vitest";
import { balloonGap } from "../../src/features/games3d/balloon-static-party/rules";
import { runRally } from "../../src/features/games3d/domino-rally/rules";
import { STANDARD_GRAVITY, COULOMB_CONSTANT } from "../../src/physics/core";
import { solveHangingSeparation } from "../../src/physics/electromagnetism";
import { calculateAirDensity, calculateFloatTemperature, calculateHotAirLift } from "../../src/physics/fluids";
import { calculateCrownGlassIndex, calculateLampDistanceForShadow, calculatePenumbraWidth, calculatePrismDeviation, calculateShadowSize } from "../../src/physics/optics";

describe("new playground physics", () => {
  it("prism: deviation is smallest for a symmetric ray, violet bends more, and steep rays are trapped", () => {
    expect(calculateCrownGlassIndex(589)).toBeCloseTo(1.5167, 3);
    const n = calculateCrownGlassIndex(550);
    const symmetric = (Math.asin(n * Math.sin(Math.PI / 6)) * 180) / Math.PI;
    const minimum = 2 * symmetric - 60;
    expect(calculatePrismDeviation(symmetric, 60, n)).toBeCloseTo(minimum, 9);
    for (const incidence of [symmetric - 5, symmetric + 5]) expect(calculatePrismDeviation(incidence, 60, n)!).toBeGreaterThan(minimum);
    expect(calculatePrismDeviation(20, 60, n)).toBeNull();
  });

  it("shadows follow similar triangles; a point lamp gives no blur", () => {
    expect(calculateShadowSize(0.1, 0.5, 3)).toBeCloseTo(0.6, 12);
    expect(calculateLampDistanceForShadow(0.1, 0.6, 3)).toBeCloseTo(0.5, 12);
    expect(calculatePenumbraWidth(0.02, 1, 3)).toBeCloseTo(0.04, 12);
    expect(calculatePenumbraWidth(0, 1, 3)).toBe(0);
    expect(() => calculateShadowSize(0.1, 3, 2)).toThrow(RangeError);
    expect(() => calculatePenumbraWidth(0.02, 3, 2)).toThrow(RangeError);
  });

  it("hot air: ideal-gas density, and lift equals the load at the float temperature", () => {
    expect(calculateAirDensity(288.15)).toBeCloseTo(1.225, 2);
    const float = calculateFloatTemperature(2800, 500, 288.15);
    expect(calculateHotAirLift(2800, float, 288.15)).toBeCloseTo(500 * STANDARD_GRAVITY, 6);
    expect(() => calculateFloatTemperature(10, 1000, 288.15)).toThrow(RangeError);
  });

  it("charged balloons hang where Coulomb's push balances gravity", () => {
    const q = 100e-9;
    const d = solveHangingSeparation(-q, -q, 0.003, 0.5);
    const angle = Math.asin(d / 2 / 0.5);
    expect(Math.tan(angle)).toBeCloseTo((COULOMB_CONSTANT * q * q) / d ** 2 / (0.003 * STANDARD_GRAVITY), 6);
    expect(solveHangingSeparation(q, -q, 0.003, 0.5)).toBe(0);
    expect(balloonGap(-4, -4)).toBeGreaterThan(balloonGap(-3, -3));
    expect(() => solveHangingSeparation(q, q, 0, 0.5)).toThrow(RangeError);
  });

  it("collisions pass momentum along a chain, losing a little each bump", () => {
    const one = runRally(0, 0.5, 0.2);
    expect(one.ballSpeed).toBeCloseTo(Math.sqrt(2 * STANDARD_GRAVITY * 0.5), 12);
    expect(one.blockSpeed).toBeCloseTo(0.95 * one.ballSpeed, 12);
    expect(runRally(1, 0.5, 0.2).blockSpeed).toBeCloseTo(0.95 ** 3 * one.ballSpeed, 12);
    expect(runRally(2, 0.8, 0.4).blockSpeed).toBeGreaterThan(runRally(2, 0.8, 0.2).blockSpeed);
  });
});
