import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, matchRoutes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { router } from "../../src/app/router";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { PHYSICS_WORLDS, findCatalogEntry, getPlayableGameIds } from "../../src/data/games/gameCatalog";
import { KNOWLEDGE_BASE } from "../../src/data/knowledge";
import { HomePage } from "../../src/features/home/HomePage";
import { dailyChallengeDays, isChallengeCompleteOnDay, toLocalDateKey } from "../../src/game-engine/progression/challenges";
import { MERGED_GAMES } from "../../src/game-engine/progression/mergedGames";
import { useProgressStore } from "../../src/store/progressStore";
import type { GameResult } from "../../src/types/progress";

const result = (gameId: string, completedAt: string, score = 300): GameResult => ({ gameId, score, difficulty: "Beginner", completionStatus: "completed", completedAt });

describe("content connected to the games (ROADMAP task 321)", () => {
  it("makes every game a chapter of exactly one world story", () => {
    expect(getPlayableGameIds().sort()).toEqual(ARCADE_GAMES.map((game) => game.id).sort());
    for (const game of ARCADE_GAMES) expect(findCatalogEntry(game.id)).toMatchObject({ kind: "game", title: game.title, path: game.path });
  });

  it("points every game challenge at a level that exists, and says which game and level", () => {
    for (const { id, description, path, requirement } of CHALLENGES) {
      expect(requirement.kind, id).not.toBe("game-score");
      if (requirement.kind !== "game-level") continue;
      const game = ARCADE_GAMES.find((candidate) => candidate.id === requirement.gameId)!;
      expect(game, id).toBeDefined();
      expect(requirement.level, id).toBeLessThanOrEqual(game.levelCount);
      expect(path, id).toBe(game.path);
      expect(description, id).toContain(game.title);
      expect(description, id).toMatch(new RegExp(`(level|mission) ${requirement.level}\\b`));
    }
  });

  it("sends every challenge to a page that exists", () => {
    for (const { id, path } of CHALLENGES) {
      // The last matched route is the not-found page when nothing else fits.
      expect(matchRoutes(router.routes, path)?.at(-1)?.route.path, `${id}: ${path}`).not.toBe("*");
    }
  });

  it("names no replaced game in challenges, world stories or the Knowledge Base", () => {
    const current = ARCADE_GAMES.map((game) => game.title);
    const old = Object.values(MERGED_GAMES).map((game) => game.title).filter((title) => !current.some((name) => name.includes(title)));
    const text = JSON.stringify([CHALLENGES.map((challenge) => challenge.description), PHYSICS_WORLDS, KNOWLEDGE_BASE]);
    expect(old.filter((title) => text.includes(title))).toEqual([]);
  });

  it("keeps a daily sticker earned in a game that a challenge has since moved away from", () => {
    const sharpshooter = CHALLENGES.find((challenge) => challenge.id === "sharpshooter")!;
    const at = new Date(2026, 10, 3, 12).toISOString();
    const context = { results: [result("projectile-master", at)], experiments: [] };
    expect(isChallengeCompleteOnDay(sharpshooter, context, toLocalDateKey(new Date(at)))).toBe(true);
    expect(isChallengeCompleteOnDay(sharpshooter, context, "2026-11-04")).toBe(false);
    expect(dailyChallengeDays([sharpshooter], context, new Date(2026, 10, 5, 12))).toEqual([toLocalDateKey(new Date(at))]);
  });

  it("offers a partly won game on Home and a way into the Games section", async () => {
    await act(() => useProgressStore.getState().recordGameResult(result("kingfisher-dive@1", new Date().toISOString())));
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    expect((await screen.findByRole("link", { name: /Continue Kingfisher Dive/ })).getAttribute("href")).toBe("/games/kingfisher-dive");
    expect(screen.getByRole("link", { name: "Play a game" }).getAttribute("href")).toBe("/games");
  });
});
