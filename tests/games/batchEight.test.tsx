import { describe, expect, it } from "vitest";
import { BIKE_META, BIKE_ROUNDS, runBike, type BikeRound } from "../../src/features/games/bicycle-physics/bicyclePhysics";
import { BicyclePhysicsPage } from "../../src/features/games/bicycle-physics/BicyclePhysicsPage";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { checkGuards, playThrough } from "../helpers/playthrough";

const [gear, climb, aero] = BIKE_ROUNDS as [BikeRound, BikeRound, BikeRound];

describe("Bicycle Physics (worked by hand)", () => {
  it("round 1: 22 or 21 teeth gives about 25 km/h at 90 rpm; the wheel torque is 40 × 22/48 ≈ 18 N·m", () => {
    const o = runBike(gear, { front: 48, rear: 22 });
    expect(o.speedKmh).toBeCloseTo(24.74, 1);
    expect(o.wheelTorque).toBeCloseTo(18.33, 1);
    expect(o.success).toBe(true);
    expect(runBike(gear, { front: 48, rear: 21 }).success).toBe(true);
    expect(runBike(gear, { front: 48, rear: 15 }).feedback).toMatch(/too fast/);
    expect(runBike(gear, { front: 48, rear: 30 }).feedback).toMatch(/too slow/);
    expect(runBike(gear, { front: 48, rear: 11 }).driveForce).toBeLessThan(runBike(gear, { front: 48, rear: 30 }).driveForce);
  });
  it("round 2: about 12.4 km/h on a 6 % hill takes 200 W", () => {
    expect(runBike(climb, { grade: 6, speed: 12.4 }).success).toBe(true);
    expect(runBike(climb, { grade: 6, speed: 25 }).feedback).toMatch(/more than the 200 W/);
    expect(runBike(climb, { grade: 6, speed: 6 }).feedback).toMatch(/less than the 200 W/);
  });
  it("round 3: C_dA 0.25 m² holds 40 km/h on 250 W; a sprawled position cannot", () => {
    const ok = runBike(aero, { speed: 40, dragArea: 0.25 });
    expect(ok.powerWatts).toBeCloseTo(252, -1);
    expect(ok.success).toBe(true);
    expect(runBike(aero, { speed: 40, dragArea: 0.4 }).feedback).toMatch(/tuck in tighter/);
  });
  it("guards and plays through", async () => {
    checkGuards(BicyclePhysicsPage, BIKE_META, { sliders: { "Rear sprocket teeth": 15 }, prediction: 22, feedback: /too fast/ });
  });
  it("completes", async () => {
    await playThrough(BicyclePhysicsPage, BIKE_META, [
      { sliders: { "Rear sprocket teeth": 22 }, prediction: 21.8 },
      { sliders: { Speed: 12.4 }, prediction: 12.4 },
      { sliders: { "Drag area C_dA": 0.25 }, prediction: 0.247 },
    ]);
  });
});

describe("catalog", () => {
  it("lists the round-based games of this batch and drops them from coming soon", () => {
    // The nuclear games of this batch are now part of the 3D games (Phase 14.10).
    for (const id of ["bicycle-physics"]) {
      expect(findCatalogEntry(id)?.kind).toBe("game");
    }
    expect(PHYSICS_WORLDS.find((w) => w.id === "nuclear")!.comingSoon).toEqual([]);
    expect(PHYSICS_WORLDS.find((w) => w.id === "everyday")!.comingSoon).toEqual([]);
  });
});
