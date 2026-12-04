import { describe, expect, it } from "vitest";
import { SHAPE_FACTORS, SHAPE_NAMES, calculateRollingAcceleration } from "../../src/physics/mechanics";
import { STANDARD_GRAVITY } from "../../src/physics/core";

describe("rolling shapes", () => {
  it("names every shape and orders them by how far their mass is from the axle", () => {
    expect(Object.keys(SHAPE_NAMES).sort()).toEqual(Object.keys(SHAPE_FACTORS).sort());
    expect(SHAPE_FACTORS.hoop).toBeGreaterThan(SHAPE_FACTORS["hollow-sphere"]);
    expect(SHAPE_FACTORS["hollow-sphere"]).toBeGreaterThan(SHAPE_FACTORS.disc);
    expect(SHAPE_FACTORS.disc).toBeGreaterThan(SHAPE_FACTORS["solid-sphere"]);
    expect(calculateRollingAcceleration(SHAPE_FACTORS.hoop, 30)).toBeCloseTo(STANDARD_GRAVITY / 4, 12);
  });
});
