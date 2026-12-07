import { describe, expect, it } from "vitest";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { PHYSICS_TOPICS } from "../../src/data/topics";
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
      "reactor-operator": "nuclear",
    };
    for (const [id, world] of Object.entries(expected)) {
      expect(findCatalogEntry(id)?.path).toBe(`/worlds/${world}/${id}`);
    }
    // Honey Drop Race is now the lab levels of Potion Racers.
    expect(findCatalogEntry("potion-racers")?.path).toBe("/games/potion-racers");
    // Both waves games of this phase were rebuilt in 3D: Resonance Swing is now part of Opera Glass Smash.
    expect(findCatalogEntry("opera-glass-smash")?.path).toBe("/games/opera-glass-smash");
    expect(findCatalogEntry("doppler-chase")?.path).toBe("/games/doppler-chase");
    // Star Classifier is now the telescope levels of Star Garden.
    expect(findCatalogEntry("star-garden")?.path).toBe("/games/star-garden");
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
