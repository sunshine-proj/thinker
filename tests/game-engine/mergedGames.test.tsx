import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { findCatalogEntry } from "../../src/data/games/gameCatalog";
import { StickerAlbum } from "../../src/features/arcade/StickerAlbum";
import { RETIRED_STICKER_PAGES } from "../../src/features/arcade/retiredStickers";
import { summarizeArcadeGame } from "../../src/game-engine/progression/arcadeProgress";
import { isChallengeComplete } from "../../src/game-engine/progression/challenges";
import { MERGED_GAMES } from "../../src/game-engine/progression/mergedGames";
import { retiredWorldLinks, upgradeResults } from "../../src/game-engine/progression/migration";
import { useProgressStore } from "../../src/store/progressStore";
import type { GameResult } from "../../src/types/progress";

const result = (gameId: string, stars = 3, completionStatus: GameResult["completionStatus"] = "completed") =>
  ({ id: gameId, gameId, score: 300, stars, completionStatus, completedAt: "2026-11-01T10:00:00.000Z", difficulty: "beginner" }) as unknown as GameResult;

describe("games merged into the Phase 13 flagships (ROADMAP task 278)", () => {
  it("point every merged game at a game that exists, with levels inside its range", () => {
    for (const [id, merged] of Object.entries(MERGED_GAMES)) {
      const target = ARCADE_GAMES.find((game) => game.id === merged.to);
      expect(target, id).toBeDefined();
      expect(ARCADE_GAMES.some((game) => game.id === id), `${id} is no longer listed`).toBe(false);
      if (!merged.level) continue;
      for (let level = 0; level < 10; level += 1) expect(merged.level(level)).toBeLessThan(target!.levelCount);
    }
  });

  it("count an old level in the new game too, keeping the original record", () => {
    const stored = [result("magnetic-maze-arcade@3", 2), result("slingshot-probe@7"), result("light-up-the-city@1")];
    const read = upgradeResults(stored);
    expect(read.map((item) => item.gameId)).toEqual(["magnetic-maze-arcade@3", "slingshot-probe@7", "light-up-the-city@1", "magnetic-pull@3", "space-duel@4"]);
    expect(summarizeArcadeGame(read, "magnetic-pull", 20).bestStars[2]).toBe(2);
    expect(stored).toHaveLength(3);
  });

  it("keep titles and old addresses working", () => {
    expect(findCatalogEntry("moon-landing")).toMatchObject({ title: "Moon Landing", path: "/games/rocket-builder" });
    expect(findCatalogEntry("magnetic-maze")?.path).toBe("/games/magnetic-pull");
    expect(retiredWorldLinks()).toContainEqual(["worlds/astronomy/moon-landing/live", "/games/rocket-builder"]);
    expect(retiredWorldLinks()).toContainEqual(["worlds/astronomy/asteroid-mission", "/games/space-duel"]);
  });

  it("let the soft-landing challenge be met in Rocket Builder or by an old Moon Landing result", () => {
    const challenge = CHALLENGES.find((item) => item.id === "soft-landing")!;
    const context = { results: [] as GameResult[], levelResults: [] as GameResult[], experiments: [], predictions: [] };
    expect(isChallengeComplete(challenge, context)).toBe(false);
    expect(isChallengeComplete(challenge, { ...context, levelResults: [result("rocket-builder@7")] })).toBe(true);
    expect(isChallengeComplete(challenge, { ...context, results: [result("moon-landing")] })).toBe(true);
  });

  it("keep stickers earned in a merged game on their own page, only for players who have them", () => {
    useProgressStore.setState({ levelResults: [result("maglev-dash@1")] });
    render(<MemoryRouter><StickerAlbum /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /Maglev Dash \(earlier game\) 1 of 4 stickers/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Magnet Fishing/ })).toBeNull();
    for (const page of RETIRED_STICKER_PAGES) expect(MERGED_GAMES[page.id], page.id).toBeDefined();
    useProgressStore.setState({ levelResults: [] });
  });
});
