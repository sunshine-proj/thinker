import { describe, expect, it } from "vitest";
import { WATER_REFRACTIVE_INDEX } from "../../src/physics/core";
import { findApparentPosition } from "../../src/physics/optics";

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

describe("apparent position of an underwater object (Snell's law)", () => {
  it("looking straight down, the object appears at real depth × n_air / n_water (about 3/4)", () => {
    const seen = findApparentPosition({ x: 0, y: 1.5 }, { x: 0, y: -2 }, WATER_REFRACTIVE_INDEX);
    expect(seen.apparentDepth).toBeCloseTo(2 / 1.333, 12);
    expect(seen.y).toBeCloseTo(-seen.apparentDepth, 12);
    expect(seen.objectAngleDegrees).toBe(0);
  });

  it("finds the surface point where n₁ sin θ₁ = n₂ sin θ₂ holds", () => {
    const seen = findApparentPosition({ x: 0, y: 1.2 }, { x: 3, y: -1.5 }, WATER_REFRACTIVE_INDEX);
    expect(WATER_REFRACTIVE_INDEX * Math.sin(toRadians(seen.objectAngleDegrees))).toBeCloseTo(Math.sin(toRadians(seen.eyeAngleDegrees)), 10);
    // The light leaves the water between the object and the eye, nearer the object (it bends away from the normal).
    expect(seen.surfaceX).toBeGreaterThan(0);
    expect(seen.surfaceX).toBeLessThan(3);
    expect(seen.eyeAngleDegrees).toBeGreaterThan(seen.objectAngleDegrees);
    // Vertical-line image: depth · tan θ_water / tan θ_air, straight above the object.
    expect(seen.apparentDepth).toBeCloseTo(1.5 * Math.tan(toRadians(seen.objectAngleDegrees)) / Math.tan(toRadians(seen.eyeAngleDegrees)), 9);
    expect(seen.x).toBe(3);
  });

  it("makes objects look shallower the more obliquely they are seen", () => {
    const depths = [0.5, 2, 4, 8].map((distance) => findApparentPosition({ x: 0, y: 1 }, { x: distance, y: -1 }, WATER_REFRACTIVE_INDEX).apparentDepth);
    for (let i = 1; i < depths.length; i += 1) {
      expect(depths[i]).toBeLessThan(depths[i - 1] as number);
    }
    expect(depths[0]).toBeLessThan(1 / 1.333 + 1e-9);
  });

  it("is symmetric: an eye to the left of the object sees the same depth as one to the right", () => {
    const right = findApparentPosition({ x: 2, y: 1 }, { x: 0, y: -1 }, WATER_REFRACTIVE_INDEX);
    const left = findApparentPosition({ x: -2, y: 1 }, { x: 0, y: -1 }, WATER_REFRACTIVE_INDEX);
    expect(left.apparentDepth).toBeCloseTo(right.apparentDepth, 12);
    expect(left.surfaceX).toBeCloseTo(-right.surfaceX, 12);
  });

  it("shows no shift when both media have the same index", () => {
    const seen = findApparentPosition({ x: 0, y: 1 }, { x: 2, y: -1 }, 1, 1);
    expect(seen.apparentDepth).toBeCloseTo(1, 10);
  });

  it("rejects impossible set-ups", () => {
    expect(() => findApparentPosition({ x: 0, y: -1 }, { x: 0, y: -1 }, 1.333)).toThrow(RangeError);
    expect(() => findApparentPosition({ x: 0, y: 1 }, { x: 0, y: 0.5 }, 1.333)).toThrow(RangeError);
    expect(() => findApparentPosition({ x: 0, y: 1 }, { x: 0, y: -1 }, 0)).toThrow(RangeError);
    expect(() => findApparentPosition({ x: Number.NaN, y: 1 }, { x: 0, y: -1 }, 1.333)).toThrow(RangeError);
  });
});
