import { describe, expect, it } from "vitest";
import { ASTEROID, MARS, gravityAtHeight, muOf } from "../../src/physics/astronomy/launch";
import { electronShells } from "../../src/physics/quantum";

describe("electron shells", () => {
  it("fill 2, 8, 8, 2 from the inside, for up to 20 electrons", () => {
    expect(electronShells(11)).toEqual([2, 8, 1]);
    expect(electronShells(20)).toEqual([2, 8, 8, 2]);
    expect(() => electronShells(21)).toThrow(RangeError);
  });
});

describe("launch worlds", () => {
  it("have their surface gravity at height zero, and Mars pulls far harder than an asteroid", () => {
    for (const world of [MARS, ASTEROID]) {
      expect(gravityAtHeight(world, 0)).toBeCloseTo(world.gravity, 12);
      expect(muOf(world)).toBeCloseTo(world.gravity * world.radius ** 2, 6);
    }
    expect(MARS.gravity).toBeCloseTo(3.71, 12);
    expect(gravityAtHeight(MARS, MARS.radius)).toBeCloseTo(MARS.gravity / 4, 12);
    expect(ASTEROID.airDensity).toBe(0);
  });
});
