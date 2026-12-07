import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/play3d/arcadeTypes";
import { COASTERS, FLOOR_Y, HEIGHT_STEP, MAX_HEIGHT, MAX_RADIUS, MIN_HEIGHT, MIN_RADIUS, PX_PER_M, RADIUS_STEP, checkRide, createCoaster, rollerCoaster, stepCoaster, type CoasterState } from "../../src/features/games3d/roller-coaster/rules";
import { STANDARD_GRAVITY as g } from "../../src/physics/core";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const range = (low: number, high: number, step: number) => Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);

/** A shape the keys can reach that passes the safety checks. */
function design(level: number) {
  const coaster = COASTERS[level]!;
  const heights = coaster.adjust === "radius" ? [coaster.height] : range(MIN_HEIGHT, MAX_HEIGHT, HEIGHT_STEP);
  const radii = coaster.adjust === "height" ? [coaster.radius] : range(MIN_RADIUS, MAX_RADIUS, RADIUS_STEP);
  for (const radius of radii) for (const height of heights) if (checkRide(coaster, height, radius).passed) return { height, radius };
  return null;
}

const engineer = (want: { height: number; radius: number }) => (_t: number, s: CoasterState) => {
  if (s.phase !== "building") return {};
  if (Math.abs(s.height - want.height) > 0.01) return { press: [s.height < want.height ? "up" : "down"] };
  if (Math.abs(s.radius - want.radius) > 0.01) return { press: [s.radius < want.radius ? "wider" : "tighter"] };
  return { press: ["go"] };
};

describe("Roller Coaster Engineer", () => {
  it("keeps the hand-worked windows of the three coasters it grew from", () => {
    const [flat, friction, both] = COASTERS;
    expect(checkRide(flat!, 25.5, 10).passed).toBe(true);
    expect(checkRide(flat!, 24, 10).problem).toMatch(/Too slow/);
    expect(checkRide(flat!, 30, 10).problem).toMatch(/above the 6.5 g limit/);
    expect(checkRide(flat!, 25.5, 10).bottomSpeed).toBeCloseTo(Math.sqrt(2 * g * 25.5), 8);
    // Friction costs the same as μs = 3 m of height.
    expect(checkRide(friction!, 25.5, 10).passed).toBe(false);
    expect(checkRide(friction!, 28.5, 10).passed).toBe(true);
    expect(checkRide(both!, 30, 10).passed).toBe(true);
    expect(checkRide(both!, 29, 10).problem).toMatch(/needs 0.3 g/);
    const ride = checkRide(flat!, 26, 10);
    expect(ride.bottomG - ride.topG!).toBeCloseTo(6, 8);
  });

  it("needs the same hill on the Moon", () => {
    const moon = COASTERS.find((coaster) => coaster.title === "Moon park")!;
    expect(checkRide(moon, 25.5, 10).passed).toBe(true);
    expect(checkRide(moon, 25.5, 10).topG).toBeCloseTo(checkRide(COASTERS[0]!, 25.5, 10).topG!, 8);
  });

  it.each(COASTERS.map((coaster, level) => [level + 1, coaster.title, level] as const))("coaster %i (%s) can be won with the keys, and not as first found", (_n, _title, level) => {
    expect(checkRide(COASTERS[level]!, COASTERS[level]!.height, COASTERS[level]!.radius).passed).toBe(false);
    const want = design(level)!;
    expect(want).not.toBeNull();
    const result = runArcadeLevel(rollerCoaster, level, engineer(want), 120);
    expect(result.verdict.status, result.verdict.message).toBe("won");
  });

  it("drops the car off the loop from too low a hill, and stalls it on rough track", () => {
    const low = runArcadeLevel(rollerCoaster, 0, engineer({ height: 22, radius: 10 }), 60);
    expect(low.state.fall).not.toBeNull();
    expect(low.verdict.message).toMatch(/left the track/);
    const stalled = runArcadeLevel(rollerCoaster, 6, engineer({ height: 8, radius: 8 }), 60);
    expect(stalled.verdict.status).toBe("lost");
    expect(stalled.verdict.message).toMatch(/Friction used up/);
  });

  it("shapes the hill by dragging it", () => {
    const state = stepCoaster(createCoaster(0), { ...idle, pointer: { x: 80, y: FLOOR_Y - 26 * PX_PER_M, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 240, 0);
    expect(state.height).toBe(26);
  });
});
