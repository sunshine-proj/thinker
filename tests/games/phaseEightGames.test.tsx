import { describe, expect, it } from "vitest";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { PHYSICS_TOPICS } from "../../src/data/topics";
import { HONEY_META, HONEY_ROUNDS, runHoney } from "../../src/features/games/honey-drop-race/honeyDropRace";
import { HoneyDropRacePage } from "../../src/features/games/honey-drop-race/HoneyDropRacePage";
import { REACTOR_META, REACTOR_ROUNDS, runReactor } from "../../src/features/games/reactor-operator/reactorOperator";
import { ReactorOperatorPage } from "../../src/features/games/reactor-operator/ReactorOperatorPage";
import { playThrough } from "../helpers/playthrough";

const round = <T,>(rounds: readonly T[], i: number) => rounds[i] as T;

describe("every PRD §4.2 topic is taught by at least one game or experiment (task 98)", () => {
  it.each(PHYSICS_TOPICS.map((topic) => [topic.id, topic] as const))("%s", (id) => {
    const games = [...PHYSICS_WORLDS.flatMap((world) => world.entries), ...ARCADE_GAMES].filter((entry) => entry.topics.includes(id));
    expect(games.length, `nothing teaches ${id}`).toBeGreaterThan(0);
  });

  it("registers the games of this phase in their worlds", () => {
    const expected: Record<string, string> = {
      "honey-drop-race": "fluids", "reactor-operator": "nuclear",
    };
    for (const [id, world] of Object.entries(expected)) {
      expect(findCatalogEntry(id)?.path).toBe(`/worlds/${world}/${id}`);
    }
    // Both waves games of this phase were rebuilt in 3D: Resonance Swing is now part of Opera Glass Smash.
    expect(findCatalogEntry("opera-glass-smash")?.path).toBe("/games/opera-glass-smash");
    expect(findCatalogEntry("doppler-chase")?.path).toBe("/games/doppler-chase");
    // Star Classifier is now the telescope levels of Star Garden.
    expect(findCatalogEntry("star-garden")?.path).toBe("/games/star-garden");
  });
});

describe("Honey Drop Race", () => {
  it("falls 10 cm in 9.8 s, measures 7.9 Pa·s and keeps Re < 1 below 3.8 mm", () => {
    expect(runHoney(round(HONEY_ROUNDS, 0), { radius: 1, time: 9.8 }).predictionActual).toBeCloseTo(9.82, 1);
    expect(runHoney(round(HONEY_ROUNDS, 1), { radius: 1.5, viscosity: 7.9 }).predictionActual).toBeCloseTo(7.88, 1);
    expect(runHoney(round(HONEY_ROUNDS, 1), { radius: 1.5, viscosity: 7.9 }).success).toBe(true);
    expect(runHoney(round(HONEY_ROUNDS, 2), { viscosity: 1.41, radius: 3.75 }).success).toBe(true);
    expect(runHoney(round(HONEY_ROUNDS, 2), { viscosity: 1.41, radius: 5 }).feedback).toMatch(/smaller ball/);
  });
  it("plays through", async () => {
    await playThrough(HoneyDropRacePage, HONEY_META, [{ sliders: { "Time between the marks": 9.8 }, prediction: 10 }, { sliders: { Viscosity: 7.9 }, prediction: 8 }, { sliders: { "Ball radius": 3.75 }, prediction: 3.8 }]);
  });
});

describe("Reactor Operator", () => {
  it("is critical at 50 %, doubles in about a minute at k = 1.0008 and keeps a 20 s period at k = 1.0025", () => {
    expect(runReactor(round(REACTOR_ROUNDS, 0), { withdrawn: 1.05, insertion: 50 }).success).toBe(true);
    expect(runReactor(round(REACTOR_ROUNDS, 0), { withdrawn: 1.05, insertion: 30 }).feedback).toMatch(/grows/);
    expect(runReactor(round(REACTOR_ROUNDS, 1), { k: 1.0008 }).success).toBe(true);
    expect(runReactor(round(REACTOR_ROUNDS, 2), { k: 1.0025 }).success).toBe(true);
    expect(runReactor(round(REACTOR_ROUNDS, 2), { k: 1.004 }).feedback).toMatch(/too short/);
    const prompt = runReactor(round(REACTOR_ROUNDS, 2), { k: 1.008 });
    expect(prompt.periodSeconds).toBeNull();
    expect(prompt.feedback).toMatch(/prompt criticality/);
  });
  it("plays through", async () => {
    await playThrough(ReactorOperatorPage, REACTOR_META, [{ sliders: { "Rod insertion": 50 }, prediction: 50 }, { sliders: { "Multiplication factor k": 1.0008 }, prediction: 1.0008 }, { sliders: { "Multiplication factor k": 1.0025 }, prediction: 1.0025 }]);
  });
});
