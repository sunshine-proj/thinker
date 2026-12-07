import { describe, expect, it } from "vitest";
import { jarFrequency } from "../../src/features/games3d/bottle-band/rules";
import { wireCity } from "../../src/physics/electromagnetism";
import { advanceProjectile, launchProjectile } from "../../src/physics/mechanics";
import { calculateClosedPipeFrequency, calculateWaterDepthForFrequency } from "../../src/physics/waves";


describe("playground physics", () => {
  it("adds wind exactly: x = v t + ½ a t²", () => {
    let state = launchProjectile(0, 0, 10, 0);
    for (let i = 0; i < 100; i += 1) state = advanceProjectile(state, 0.01, 0, 2);
    expect(state.x).toBeCloseTo(10 + 1, 9);
    expect(state.vx).toBeCloseTo(12, 9);
  });

  it("tunes a closed pipe: f = v / 4(L + 0.6 r), more water → higher note", () => {
    expect(calculateClosedPipeFrequency(0.25, 0, 343)).toBeCloseTo(343, 9);
    const depth = calculateWaterDepthForFrequency(0.25, 0.03, 343, 440);
    expect(calculateClosedPipeFrequency(0.25 - depth, 0.03, 343)).toBeCloseTo(440, 9);
    expect(jarFrequency(10)).toBeGreaterThan(jarFrequency(5));
  });

  it("wires bulbs: series streets share the voltage, parallel streets add current", () => {
    const city = wireCity(24, 24, 6, 2);
    expect(city.streets).toHaveLength(3);
    expect(city.streets[0]?.currentAmperes).toBeCloseTo(0.5, 12);
    expect(city.streets[0]?.bulbPowerWatts).toBeCloseTo(6, 12);
    expect(city.totalCurrentAmperes).toBeCloseTo(1.5, 12);
    expect(wireCity(24, 24, 5, 2).streets.map((street) => street.bulbs)).toEqual([2, 2, 1]);
    expect(() => wireCity(12, 24, 4, 0)).toThrow(RangeError);
  });
});
