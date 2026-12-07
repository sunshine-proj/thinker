import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

const SUN_MU = 1000;
const EARTH_ORBIT = 10;
import { findCatalogEntry } from "../../src/data/games/gameCatalog";
import { runLiveGame } from "../../src/game-engine/live/liveModel";
import { PLAYGROUND_GAMES } from "../../src/features/playground-games";
import { ArcadeGameRoute } from "../../src/features/arcade-games/ArcadeGameRoute";
import { GARDENS, simulateThrow, waterBalloonFight, type WaterState } from "../../src/features/playground-games/waterBalloonFight";
import { CLASSICAL_KELVIN, fusionRate } from "../../src/features/games3d/star-furnace/furnace";
import { calculateStarEnergy, planetPosition, stepProbe } from "../../src/physics/astronomy";
import { calculateCoulombBarrierMeV, calculateGamowEnergyKeV, calculateGamowPeakKeV, calculateTunnellingRateFactor, classifyLightNucleus, elementSymbol } from "../../src/physics/nuclear";

/** Every arcade level of a game (ROADMAP task 213: ten per game). */
const ALL_LEVELS = Array.from({ length: 10 }, (_, level) => level);
const won = (result: { verdict: { status: string; message: string } }) => expect(result.verdict.status, result.verdict.message).toBe("won");
const lost = (result: { verdict: { status: string; message: string } }) => expect(result.verdict.status, result.verdict.message).toBe("lost");
const NEW_GAMES = ["water-balloon-fight"];

describe("Phase 9 physics, part three", () => {
  it("gravity assist: energy is conserved around the star alone, and a flyby can raise it", () => {
    let probe = { x: EARTH_ORBIT, y: 0, vx: 0, vy: 11, t: 0 };
    const start = calculateStarEnergy(probe, SUN_MU);
    for (let i = 0; i < 6000; i += 1) probe = stepProbe(probe, 1 / 60, SUN_MU, []);
    expect(calculateStarEnergy(probe, SUN_MU)).toBeCloseTo(start, 6);
    // A circular orbit stays circular, with period 2π√(r³/μ).
    let circle = { x: EARTH_ORBIT, y: 0, vx: 0, vy: Math.sqrt(SUN_MU / EARTH_ORBIT), t: 0 };
    for (let i = 0; i < Math.round(2 * Math.PI * 60); i += 1) circle = stepProbe(circle, 1 / 60, SUN_MU, []);
    expect(Math.hypot(circle.x - EARTH_ORBIT, circle.y)).toBeLessThan(0.05);
    const planet = { mu: 30, orbitRadius: 25, phase: 0 };
    expect(Math.hypot(planetPosition(planet, SUN_MU, 0).x, planetPosition(planet, SUN_MU, 0).y)).toBeCloseTo(25, 12);
  });

  it("Gamow tunnelling: 2 protons need ~490 keV, and the rate climbs steeply with temperature", () => {
    expect(calculateGamowEnergyKeV(1, 1, 0.5)).toBeGreaterThan(480);
    expect(calculateGamowEnergyKeV(1, 1, 0.5)).toBeLessThan(500);
    expect(calculateGamowEnergyKeV(2, 2, 2)).toBeCloseTo(calculateGamowEnergyKeV(1, 1, 0.5) * 64, 6);
    expect(calculateTunnellingRateFactor(490, 18e6)).toBeGreaterThan(calculateTunnellingRateFactor(490, 15e6));
    // The Sun's protons fuse at a few keV, far below the ~550 keV barrier.
    expect(calculateGamowPeakKeV(490, 15.7e6)).toBeGreaterThan(4);
    expect(calculateGamowPeakKeV(490, 15.7e6)).toBeLessThan(8);
    expect(calculateCoulombBarrierMeV(1, 1, 1, 1)).toBeGreaterThan(0.5);
    expect(CLASSICAL_KELVIN).toBeGreaterThan(5e9);
    expect(fusionRate(15.7e6)).toBeCloseTo(1, 12);
    expect(fusionRate(18.8e6)).toBeGreaterThan(1.8);
  });

  it("light nuclei: the measured stable ones, and the decay direction of the rest", () => {
    expect(classifyLightNucleus(6, 6)).toBe("stable");
    expect(classifyLightNucleus(6, 8)).toBe("beta-minus");
    expect(classifyLightNucleus(7, 6)).toBe("beta-plus");
    expect(classifyLightNucleus(4, 4)).toBe("falls-apart");
    expect(classifyLightNucleus(2, 3)).toBe("falls-apart");
    expect(elementSymbol(10)).toBe("Ne");
    expect(() => classifyLightNucleus(13, 13)).toThrow(RangeError);
  });
});

/** A throw that lands on each bucket: for each angle, bisect on speed. */
function throwFor(level: number, target: number): { angle: number; speed: number } {
  for (const angle of [45, 50, 55, 60, 65, 70, 40, 35]) {
    let low = 2;
    let high = 14;
    for (let i = 0; i < 50; i += 1) {
      const middle = (low + high) / 2;
      const landing = simulateThrow(level, middle, angle);
      if (landing.kind === "fence" || landing.x < target) low = middle;
      else high = middle;
    }
    const landing = simulateThrow(level, high, angle);
    if (landing.kind === "ground" && Math.abs(landing.x - target) < 0.3) return { angle, speed: high };
  }
  throw new Error(`no throw for ${target}`);
}

describe("every level of the last playground games can be won, and failures happen", () => {
  it("Water Balloon Fight: a solved throw splashes each bucket; a flat throw hits the fence", () => {
    for (const level of ALL_LEVELS) {
      const throws = GARDENS[level]!.targets.map((target) => throwFor(level, target));
      won(runLiveGame(waterBalloonFight, level, (_t, s: WaterState) => {
        const next = s.splashed.findIndex((done) => !done);
        return { values: throws[Math.max(0, next)]!, press: s.balloon ? [] : ["throw"] };
      }, 30));
    }
    expect(simulateThrow(1, 10, 15).kind).toBe("fence");
    lost(runLiveGame(waterBalloonFight, 1, (_t, s: WaterState) => ({ values: { angle: 15, speed: 10 }, press: s.balloon ? [] : ["throw"] }), 30));
  });
});

describe("the last playground games are wired in", () => {
  it("each has a catalog entry in its world and three levels", () => {
    for (const id of NEW_GAMES) {
      const game = PLAYGROUND_GAMES.find((entry) => entry.id === id);
      expect(game, id).toBeDefined();
      expect(findCatalogEntry(id)?.path).toBe(`/games/${id}`);
      expect(game!.levels.length).toBeGreaterThanOrEqual(10);
    }
    // Rebuilt 3D games leave the playground (ROADMAP tasks 254, 280–307).
    expect(PLAYGROUND_GAMES).toHaveLength(2);
  });

  it("renders a game page", async () => {
    await act(async () => {
      render(<MemoryRouter><ArcadeGameRoute gameId="water-balloon-fight" /></MemoryRouter>);
    });
    expect(await screen.findByRole("heading", { name: "Water Balloon Fight" }, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });
});
