import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/play3d/arcadeTypes";
import { RACES, createRace, finishTime, judge, laneSpot, lanesOf, rackSpot, rangeOf, rollingRace, skaterInertia, skaterSpin, stepRace, type RaceState } from "../../src/features/games3d/rolling-race/rules";
import { SHAPE_FACTORS } from "../../src/physics/mechanics";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const settings = (level: number) => {
  const { low, high, step } = rangeOf(level);
  return Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => Math.round((low + i * step) * 1000) / 1000);
};
const player = (want: number) => (_t: number, s: RaceState) => {
  if (s.phase !== "setting") return {};
  if (Math.abs(s.value - want) > 0.001) return { press: [s.value < want ? "more" : "less"] };
  return { press: ["go"] };
};

describe("Rolling Race", () => {
  it("gives a hoop the head start worked out from the shape factors", () => {
    const head = 3 * (1 - (1 + SHAPE_FACTORS.disc) / (1 + SHAPE_FACTORS.hoop));
    expect(head).toBeCloseTo(0.75, 9);
    const lanes = lanesOf(0, 0.76);
    expect(finishTime(0, lanes[1]!)).toBeCloseTo(finishTime(0, lanes[0]!), 1);
    expect(judge(0, 0.76).won).toBe(true);
    expect(judge(0, 0.3).message).toMatch(/lost/);
  });

  it("keeps the skater's angular momentum as the arms move", () => {
    expect(skaterInertia(0.3) * skaterSpin(0.8, 0.3)).toBeCloseTo(skaterInertia(0.8) * 1, 12);
    expect(skaterSpin(0.8, 0.3)).toBeGreaterThan(1);
  });

  it.each(RACES.map((race, level) => [level + 1, race.title, level] as const))("race %i (%s) can be won with the keys, and not by starting at once", (_n, _title, level) => {
    const untouched = createRace(level).value;
    expect(judge(level, untouched).won).toBe(false);
    const want = settings(level).find((value) => judge(level, value).won);
    expect(want).toBeDefined();
    const result = runArcadeLevel(rollingRace, level, player(want!), 60);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(runArcadeLevel(rollingRace, level, player(untouched), 60).verdict.status).toBe("lost");
  });

  it("takes a drag down the ramp and a tap on the rack", () => {
    const spot = laneSpot(0, lanesOf(0, 0), 1, 0.5);
    expect(stepRace(createRace(0), { ...idle, pointer: { ...spot, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 120, 0).value).toBeCloseTo(0.5, 1);
    expect(stepRace(createRace(1), { ...idle, pointer: { ...rackSpot(3), down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 120, 1).value).toBe(3);
  });
});
