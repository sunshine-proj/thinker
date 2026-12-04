import { describe, expect, it } from "vitest";
import { PLANT_ROUNDS, POWER_PLANT_META, emfWaveform, runPlant, type PlantRound } from "../../src/features/games/power-plant/powerPlant";
import { PowerPlantPage } from "../../src/features/games/power-plant/PowerPlantPage";
import { checkGuards, playThrough } from "../helpers/playthrough";

const [town, efficient, grid] = PLANT_ROUNDS as [PlantRound, PlantRound, PlantRound];
describe("Power Plant (worked by hand)", () => {
  it("round 1: 500 W needs ε_peak ≈ 169.7 V, i.e. about 101 rpm", () => {
    const o = runPlant(town, { turns: 200, field: 0.8, rpm: 101 });
    expect(o.output.peakEmfVolts).toBeCloseTo(200 * 0.8 * 0.1 * ((2 * Math.PI * 101) / 60), 8);
    expect(o.success).toBe(true);
    expect(runPlant(town, { turns: 200, field: 0.8, rpm: 80 }).feedback).toMatch(/short of/);
    expect(runPlant(town, { turns: 200, field: 0.8, rpm: 130 }).feedback).toMatch(/above/);
  });

  it("round 2: efficiency requires N ≤ 111 turns", () => {
    expect(runPlant(efficient, { turns: 100, field: 0.8, rpm: 235 }).success).toBe(true);
    // 200 turns reaches 800 W at a lower speed but wastes too much in the coil.
    const wasteful = runPlant(efficient, { turns: 200, field: 0.8, rpm: 126 });
    expect(wasteful.output.loadPowerWatts).toBeGreaterThan(700);
    expect(wasteful.success).toBe(false);
    expect(wasteful.feedback).toMatch(/Only \d+% of the power reaches the load/);
  });

  it("round 3: the grid frequency is 50 Hz at 3,000 rpm and B follows from the target", () => {
    const o = runPlant(grid, { turns: 40, field: 0.23, rpm: 3000 });
    expect(o.output.frequencyHertz).toBe(50);
    expect(o.success).toBe(true);
    expect(o.output.efficiency).toBeGreaterThanOrEqual(0.95);
    expect(runPlant(grid, { turns: 100, field: 0.1, rpm: 3000 }).success).toBe(false);
  });

  it("draws two full cycles of the EMF", () => {
    const o = runPlant(town, { turns: 200, field: 0.8, rpm: 101 }).output;
    const wave = emfWaveform(o);
    expect(wave[0]!.y).toBeCloseTo(0, 8);
    expect(Math.max(...wave.map((p) => p.y))).toBeCloseTo(o.peakEmfVolts, 0);
    expect(wave.at(-1)!.x).toBeCloseTo(2 / o.frequencyHertz, 8);
  });
});

describe("pages", () => {
  it("Power Plant guards and is solved", async () => {
    checkGuards(PowerPlantPage, POWER_PLANT_META, { sliders: { "Rotation speed": 80 }, prediction: 100, feedback: /short of/ });
  });
  it("Power Plant is solved round by round", async () => {
    await playThrough(PowerPlantPage, POWER_PLANT_META, [
      { sliders: { "Rotation speed": 101 }, prediction: 169 },
      { sliders: { Turns: 100, "Rotation speed": 235 }, prediction: 197 },
      { sliders: { Turns: 40, "Magnetic field": 0.23 }, prediction: 289 },
    ]);
  });
});
