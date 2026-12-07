import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/play3d/arcadeTypes";
import { TOWNS, checkCity, createCity, lightUpTheCity, stepCity, tileSpot, type CityState } from "../../src/features/games3d/light-up-the-city/rules";

/** With the keys: take houses off (or add them to) each street, then throw the switch. */
const keys = (wanted: number) => (_t: number, s: CityState) => ({ press: [s.perStreet > wanted ? "fewer" : s.perStreet < wanted ? "more" : "switch"] });
const best = (level: number) => Array.from({ length: TOWNS[level]!.houses }, (_, i) => i + 1).find((n) => checkCity(level, n).result === "lit");

describe("Light Up the City (3D)", () => {
  it("every town can be lit with the keyboard: one bulb's worth of voltage per house on a street", () => {
    expect(TOWNS.length).toBeGreaterThanOrEqual(10);
    TOWNS.forEach((town, level) => {
      expect(best(level), town.title).toBe(Math.round(town.volts / 12));
      const result = runArcadeLevel(lightUpTheCity, level, keys(best(level)!), 5);
      expect(result.verdict.status, result.verdict.message).toBe("won");
      expect(result.stars).toBe(3);
    });
  });

  it("a town starts as one string, which is dim; wrong wiring blows a bulb or the fuse", () => {
    expect(checkCity(0, TOWNS[0]!.houses).result).toBe("dim");
    expect(checkCity(1, 1).result).toBe("fuse-blown");
    const dim = runArcadeLevel(lightUpTheCity, 0, keys(TOWNS[0]!.houses), 1);
    expect(dim.verdict.status).toBe("playing");
    const blown = runArcadeLevel(lightUpTheCity, 1, keys(1), 5);
    expect(blown.verdict.status).toBe("lost");
    expect(blown.verdict.message).toMatch(/fuse/);
  });

  it("dragging along the row of houses sets how many share a street", () => {
    const spot = tileSpot(TOWNS[0]!.houses, 1);
    const state = stepCity(createCity(0), { pointer: { ...spot, down: true }, held: new Set(), pressed: new Set([POINTER_DOWN]), guess: null }, 1 / 60, 0);
    expect(state.perStreet).toBe(1);
  });
});
