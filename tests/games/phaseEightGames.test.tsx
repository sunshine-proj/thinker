import { describe, expect, it } from "vitest";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { PHYSICS_TOPICS } from "../../src/data/topics";


describe("every PRD §4.2 topic is taught by at least one game or experiment (task 98)", () => {
  it.each(PHYSICS_TOPICS.map((topic) => [topic.id, topic] as const))("%s", (id) => {
    const games = [...PHYSICS_WORLDS.flatMap((world) => world.entries), ...ARCADE_GAMES].filter((entry) => entry.topics.includes(id));
    expect(games.length, `nothing teaches ${id}`).toBeGreaterThan(0);
  });

  it("registers the games of this phase in their worlds", () => {
    // Reactor Operator was rebuilt in 3D (Phase 14.10).
    expect(findCatalogEntry("reactor-operator")?.path).toBe("/games/reactor-operator");
    // Honey Drop Race is now the lab levels of Potion Racers.
    expect(findCatalogEntry("potion-racers")?.path).toBe("/games/potion-racers");
    // Both waves games of this phase were rebuilt in 3D: Resonance Swing is now part of Opera Glass Smash.
    expect(findCatalogEntry("opera-glass-smash")?.path).toBe("/games/opera-glass-smash");
    expect(findCatalogEntry("doppler-chase")?.path).toBe("/games/doppler-chase");
    // Star Classifier is now the telescope levels of Star Garden.
    expect(findCatalogEntry("star-garden")?.path).toBe("/games/star-garden");
  });
});
