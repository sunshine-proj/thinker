import { describe, expect, it } from "vitest";
import { COASTER_ROUNDS, ROLLER_META, rollerCoaster, runCoaster, type CoasterRound } from "../../src/features/games/roller-coaster/rollerCoaster";
import { RollerCoasterPage } from "../../src/features/games/roller-coaster/RollerCoasterPage";
import { STANDARD_GRAVITY as g } from "../../src/physics/core";
import { checkGuards, playThrough } from "../helpers/playthrough";

const [flat, friction, both] = COASTER_ROUNDS as [CoasterRound, CoasterRound, CoasterRound];

describe("Roller Coaster Engineer (worked by hand)", () => {
  it("round 1: the frictionless window is 25 m ≤ h ≤ 27.5 m", () => {
    expect(runCoaster(flat, { height: 25.5, radius: 10 }).success).toBe(true);
    expect(runCoaster(flat, { height: 24, radius: 10 }).feedback).toMatch(/too slow|runs out of speed/);
    expect(runCoaster(flat, { height: 30, radius: 10 }).feedback).toMatch(/above the 6.5 g limit/);
    const o = runCoaster(flat, { height: 25.5, radius: 10 });
    expect(o.bottomSpeed).toBeCloseTo(Math.sqrt(2 * g * 25.5), 8);
    expect(o.bottomG).toBeCloseTo(1 + (2 * 25.5) / 10, 8);
  });

  it("the bottom g-force always exceeds the top by 6 g", () => {
    const o = runCoaster(flat, { height: 26, radius: 10 });
    expect((o.bottomG as number) - (o.topG as number)).toBeCloseTo(6, 8);
  });

  it("round 2: friction costs the equivalent of μs = 3 m of height", () => {
    expect(runCoaster(friction, { height: 25.5, radius: 10 }).success).toBe(false);
    expect(runCoaster(friction, { height: 28.5, radius: 10 }).success).toBe(true);
    expect(runCoaster(friction, { height: 5, radius: 10 }).feedback).toMatch(/Friction uses up all the energy|runs out of speed/);
  });

  it("round 3: a narrow window needs top 0.3–0.5 g", () => {
    expect(runCoaster(both, { height: 30, radius: 10 }).success).toBe(true);
    expect(runCoaster(both, { height: 29, radius: 10 }).feedback).toMatch(/below the required 0.3 g/);
    expect(runCoaster(both, { height: 31, radius: 10 }).success).toBe(false);
  });

  it("scores a centred top g-force best and predicts the bottom speed", () => {
    const centred = runCoaster(both, { height: 30, radius: 10 });
    const edge = runCoaster(both, { height: 29.7, radius: 10 });
    expect(centred.accuracyFraction).toBeGreaterThan(edge.accuracyFraction);
    expect(rollerCoaster.prediction(flat)?.unit).toBe("m/s");
  });
});

describe("pages", () => {
  it("Roller Coaster guards", () => {
    checkGuards(RollerCoasterPage, ROLLER_META, { sliders: { "Hill height": 30 }, prediction: 24, feedback: /above the 6.5 g limit/ });
  });
  it("Roller Coaster is solved round by round", async () => {
    await playThrough(RollerCoasterPage, ROLLER_META, [
      { sliders: { "Hill height": 25.5 }, prediction: 22 },
      { sliders: { "Hill height": 28.5 }, prediction: 22 },
      { sliders: { "Hill height": 30, "Loop radius": 10 }, prediction: 22 },
    ]);
  });
});
