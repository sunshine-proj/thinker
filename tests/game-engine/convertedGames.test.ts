import { describe, expect, it } from "vitest";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import { findCatalogEntry, PHYSICS_WORLDS } from "../../src/data/games/gameCatalog";
import { LABS } from "../../src/features/experiments/labs";
import { isChallengeComplete } from "../../src/game-engine/progression/challenges";
import { CONVERTED_GAMES } from "../../src/game-engine/progression/mergedGames";
import type { GameResult } from "../../src/types/progress";

describe("games converted to experiments (ROADMAP task 279)", () => {
  const entries = PHYSICS_WORLDS.flatMap((world) => world.entries);

  it("lead every converted game's name to a listed experiment", () => {
    expect(Object.keys(CONVERTED_GAMES)).toHaveLength(20);
    for (const [id, converted] of Object.entries(CONVERTED_GAMES)) {
      expect(entries.some((entry) => entry.id === id), `${id} is no longer listed`).toBe(false);
      const found = findCatalogEntry(id);
      expect(found, id).toMatchObject({ title: converted.title, kind: "experiment", path: `/experiments/${converted.lab}` });
      expect(entries.some((entry) => entry.kind === "experiment" && entry.path === found!.path), found!.path).toBe(true);
    }
  });

  it("register an experiment definition behind each address that uses a data-defined lab", () => {
    const dataLabs = Object.values(CONVERTED_GAMES).filter((game) => !["lens-focal-length", "wave-interference"].includes(game.lab));
    for (const game of dataLabs) {
      const entry = entries.find((candidate) => candidate.path === `/experiments/${game.lab}`)!;
      expect(LABS.some((lab) => lab.id === entry.id), game.lab).toBe(true);
    }
  });

  it("keep challenges earned in the old game earned", () => {
    for (const [challengeId, gameId] of [["lens-maker", "lens-designer"], ["photon-hunter", "photoelectric-lab"]] as const) {
      const challenge = CHALLENGES.find((item) => item.id === challengeId)!;
      const context = { results: [] as GameResult[], levelResults: [] as GameResult[], experiments: [], predictions: [] };
      expect(isChallengeComplete(challenge, context)).toBe(false);
      const old = { id: gameId, gameId, score: 240, stars: 2, completionStatus: "completed" } as unknown as GameResult;
      expect(isChallengeComplete(challenge, { ...context, results: [old] }), challengeId).toBe(true);
    }
  });
});
