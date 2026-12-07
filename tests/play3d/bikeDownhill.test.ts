import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/play3d/arcadeModel";
import { HILLS, LEVEL_COUNT, bikeDownhill, cornerLimit, gearFacts, judgeSled, nextBend, pieceAt, runSled, sledRange, snowOf, type BikeState } from "../../src/features/games3d/bike-downhill/rules";
import { STANDARD_GRAVITY } from "../../src/physics/core";

/** With the keys: brake for each bend in time, pedal otherwise, and shift gears with the speed. */
function rider(level: number) {
  const hill = HILLS[level]!;
  return (_t: number, s: BikeState) => {
    const bend = nextBend(hill, s.distance);
    const { piece } = pieceAt(hill, s.distance);
    const decel = hill.brakeGrip * STANDARD_GRAVITY + (piece.gradePercent / 100) * STANDARD_GRAVITY;
    const limit = bend ? 0.9 * cornerLimit(hill.grip, bend.radius) : Infinity;
    const toBend = bend ? Math.max(0, bend.start - s.distance) : Infinity;
    const brake = s.speed > limit && (s.speed ** 2 - limit ** 2) / (2 * decel) + 3 * s.speed * (1 / 60) + 1 >= toBend;
    const gear = s.speed < gearFacts(1).topSpeed * 0.9 ? 1 : s.speed < gearFacts(2).topSpeed * 0.9 ? 2 : 3;
    return { held: brake ? ["brake"] : ["pedal"], press: s.gear > gear ? ["lower"] : s.gear < gear ? ["higher"] : [] };
  };
}

const settings = (level: number) => {
  const range = sledRange(snowOf(level)!.kind);
  return Array.from({ length: Math.round((range.high - range.low) / range.step) + 1 }, (_, i) => Math.round((range.low + i * range.step) * 10) / 10);
};
const sledder = (want: number) => (_t: number, s: BikeState) => {
  if (s.released) return {};
  if (Math.abs(s.setting - want) > 0.01) return { press: [s.setting < want ? "higher" : "lower"] };
  return { press: ["release"] };
};

describe("Bike Downhill Race", () => {
  it("gives each bend a top speed and each gear its own push and pace", () => {
    expect(cornerLimit(0.7, 15)).toBeCloseTo(Math.sqrt(0.7 * STANDARD_GRAVITY * 15), 12);
    expect(gearFacts(1).maxForce).toBeGreaterThan(gearFacts(3).maxForce);
    expect(gearFacts(1).topSpeed).toBeLessThan(gearFacts(3).topSpeed);
    expect(pieceAt(HILLS[0]!, 310).piece.cornerRadius).toBe(15);
  });

  it.each(HILLS.map((hill, level) => [level + 1, hill.title, level] as const))("hill %i (%s) can be won with the keys", (_n, _title, level) => {
    const result = runArcadeLevel(bikeDownhill, level, rider(level), 130);
    expect(result.verdict.status, result.verdict.message).toBe("won");
  });

  it("skids off when the bends are never braked for", () => {
    for (const level of [0, 2]) expect(runArcadeLevel(bikeDownhill, level, () => ({ held: ["pedal"] }), 130).verdict.message).toMatch(/Skid/);
  });

  it("wins both snow slopes with the keys, and loses them with a poor setting", () => {
    expect(LEVEL_COUNT).toBe(12);
    for (const level of [10, 11]) {
      const want = settings(level).find((value) => judgeSled(snowOf(level)!.kind, value).won)!;
      expect(runArcadeLevel(bikeDownhill, level, sledder(want), 60).verdict.status).toBe("won");
      expect(runArcadeLevel(bikeDownhill, level, sledder(sledRange(snowOf(level)!.kind).start), 60).verdict.status).toBe("lost");
    }
  });

  it("slips just past the angle where tan θ = μs, and glides further from higher up", () => {
    expect(runSled("slip", 7.9).slides).toBe(false);
    expect(runSled("slip", 8).slides).toBe(true);
    expect(runSled("run-out", 7.15).glide).toBeCloseTo(30.1, 0);
  });
});
