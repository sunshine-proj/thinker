import { describe, expect, it } from "vitest";
import { SHIP_META, SHIP_ROUNDS, runShip, type ShipRound } from "../../src/features/games/ship-designer/shipDesigner";
import { ShipDesignerPage } from "../../src/features/games/ship-designer/ShipDesignerPage";
import { PRESSURE_META, PRESSURE_ROUNDS, runPressure, type PressureRound } from "../../src/features/games/water-pressure/waterPressure";
import { WaterPressurePage } from "../../src/features/games/water-pressure/WaterPressurePage";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { checkGuards, playThrough } from "../helpers/playthrough";

const [river, sea, upright] = SHIP_ROUNDS as [ShipRound, ShipRound, ShipRound];
const [diver, submarine, tower] = PRESSURE_ROUNDS as [PressureRound, PressureRound, PressureRound];

describe("Ship Designer (worked by hand)", () => {
  it("round 1: 140 t of cargo gives a 2.0 m draft in fresh water", () => {
    const o = runShip(river, { density: 1000, cargo: 140 });
    expect(o.draftMeters).toBeCloseTo(2, 10);
    expect(o.freeboardMeters).toBeCloseTo(2, 10);
    expect(o.success).toBe(true);
    expect(runShip(river, { density: 1000, cargo: 300 }).feedback).toMatch(/too deep/);
    expect(runShip(river, { density: 1000, cargo: 100 }).feedback).toMatch(/too shallow/);
  });
  it("round 2: 269 t reaches the 3 m load line in seawater; 300 t overloads", () => {
    expect(runShip(sea, { density: 1025, cargo: 269 }).success).toBe(true);
    expect(runShip(sea, { density: 1025, cargo: 269 }).draftMeters).toBeCloseTo(3, 3);
    expect(runShip(sea, { density: 1025, cargo: 300 }).feedback).toMatch(/overloaded/);
    expect(runShip(sea, { density: 1025, cargo: 150 }).feedback).toMatch(/under-loaded/);
    expect(runShip(river, { density: 1000, cargo: 140 }).draftMeters).toBeGreaterThan(runShip(sea, { density: 1025, cargo: 140 }).draftMeters);
  });
  it("round 3: a 5.5 m beam is stable (GM 1.4 m); 4 m barely; 3 m capsizes; 7 m is too stiff", () => {
    expect(runShip(upright, { density: 1025, beam: 5.5 }).success).toBe(true);
    expect(runShip(upright, { density: 1025, beam: 5.5 }).metacentricHeight).toBeCloseTo(1.4, 1);
    expect(runShip(upright, { density: 1025, beam: 4 }).feedback).toMatch(/marginal/);
    expect(runShip(upright, { density: 1025, beam: 3 }).feedback).toMatch(/capsizes/);
    expect(runShip(upright, { density: 1025, beam: 7 }).feedback).toMatch(/too stiff/);
  });
  it("guards and completes", async () => {
    checkGuards(ShipDesignerPage, SHIP_META, { sliders: { Cargo: 100 }, prediction: 140, feedback: /too shallow/ });
  });
  it("plays through", async () => {
    await playThrough(ShipDesignerPage, SHIP_META, [
      { sliders: { Cargo: 140 }, prediction: 140 },
      { sliders: { Cargo: 269 }, prediction: 269 },
      { sliders: { Beam: 5.5 }, prediction: 1.4 },
    ]);
  });
});

describe("Water Pressure (worked by hand)", () => {
  it("round 1: 2 atmospheres of water is 20.2 m of seawater", () => {
    const o = runPressure(diver, { density: 1025, depth: 20.2 });
    expect(o.absolutePa / 101325).toBeCloseTo(3, 1);
    expect(o.success).toBe(true);
    expect(runPressure(diver, { density: 1025, depth: 10 }).feedback).toMatch(/less than 3/);
    expect(runPressure(diver, { density: 1025, depth: 50 }).feedback).toMatch(/more than 3/);
  });
  it("round 2: the window takes 50 kN at 70.4 m; at 68 m it is safe, at 80 m it fails", () => {
    expect(runPressure(submarine, { density: 1025, depth: 70 }).success).toBe(true);
    expect(runPressure(submarine, { density: 1025, depth: 70 }).forceNewtons! / 1000).toBeCloseTo(49.7, 0);
    expect(runPressure(submarine, { density: 1025, depth: 80 }).feedback).toMatch(/would fail/);
    expect(runPressure(submarine, { density: 1025, depth: 40 }).feedback).toMatch(/dive deeper/);
  });
  it("round 3: 30.6 m of water gives 300 kPa at the tap", () => {
    expect(runPressure(tower, { density: 1000, depth: 30.5 }).gaugePa / 1000).toBeCloseTo(299, 0);
    expect(runPressure(tower, { density: 1000, depth: 30.5 }).success).toBe(true);
    expect(runPressure(tower, { density: 1000, depth: 10 }).feedback).toMatch(/too low/);
  });
  it("guards and completes", async () => {
    checkGuards(WaterPressurePage, PRESSURE_META, { sliders: { Depth: 10 }, prediction: 20, feedback: /less than 3/ });
  });
  it("plays through", async () => {
    await playThrough(WaterPressurePage, PRESSURE_META, [
      { sliders: { Depth: 20.2 }, prediction: 20.16 },
      { sliders: { "Depth of the window": 70 }, prediction: 70.4 },
      { sliders: { "Height of the water above the tap": 30.5 }, prediction: 30.6 },
    ]);
  });
});

describe("catalog", () => {
  it("lists the games of this batch that are still round-based as playable", () => {
    const ids = ["atom-builder", "ship-designer", "water-pressure"];
    for (const id of ids) {
      expect(findCatalogEntry(id)?.kind).toBe("game");
    }
    expect(PHYSICS_WORLDS.find((w) => w.id === "astronomy")!.comingSoon).toEqual([]);
    expect(PHYSICS_WORLDS.find((w) => w.id === "modern-physics")!.comingSoon).toEqual([]);
    expect(PHYSICS_WORLDS.find((w) => w.id === "fluids")!.comingSoon).toEqual([]);
  });
});
