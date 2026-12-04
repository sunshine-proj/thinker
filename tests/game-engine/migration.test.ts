import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { GAMES_3D } from "../../src/data/games/games3d";
import { PHYSICS_WORLDS, getPlayableGameIds } from "../../src/data/games/gameCatalog";
import { RETIRED_STICKER_PAGES } from "../../src/features/arcade/retiredStickers";
import { ACHIEVEMENTS } from "../../src/game-engine/progression/achievements";
import { summarizeArcadeGame } from "../../src/game-engine/progression/arcadeProgress";
import { isChallengeComplete } from "../../src/game-engine/progression/challenges";
import { MIGRATIONS, replacementPath, resumableSessions, retiredWorldLinks, upgradeResults } from "../../src/game-engine/progression/migration";
import { PENDING_MERGES, PENDING_REBUILDS, PLANNED_MIGRATIONS } from "../../src/game-engine/progression/pendingMigrations";
import { createSyncManager, type ProgressExport } from "../../src/services/sync/progressSync";
import { MemoryProgressRepository } from "../../src/services/storage/progressRepository";
import { createProgressStore } from "../../src/store/progressStore";
import type { GameResult } from "../../src/types/progress";

/** One mapping from old ids to new ones, for results, sessions, stars, achievements, stickers, links and sync (ROADMAP task 278). */

interface Row {
  readonly title: string;
  readonly id: string;
  readonly links: readonly string[];
  readonly outcome: "Rebuild" | "Merge" | "Convert" | "Done";
  readonly target: string;
}

const inventory: Row[] = readFileSync(join(__dirname, "../../docs/GAME_INVENTORY.md"), "utf8")
  .split("\n")
  .flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const id = /^`([a-z0-9-]+)`$/.exec(cells[2] ?? "")?.[1];
    if (!id || cells.length < 8) return [];
    const live = cells[3]!.includes("and `/live`");
    const link = /`([^`]+)`/.exec(cells[3]!)![1]!;
    return [{ title: cells[1]!, id, links: live ? [link, `${link}/live`] : [link], outcome: cells[5] as Row["outcome"], target: cells[6]! }];
  });
const rows = (outcome: Row["outcome"]) => inventory.filter((row) => row.outcome === outcome);
/** The id of the game a merge row names as its target. */
const targetId = (title: string) =>
  ({ "Rocket Builder & Launcher": "rocket-builder", "Magnetic Pull": "magnetic-pull", "Space Duel": "space-duel", Snooker: "snooker" })[title] ??
  inventory.find((row) => row.title === title && (row.outcome === "Rebuild" || row.outcome === "Done"))?.id;

const result = (gameId: string, stars = 3, completedAt = "2026-11-01T10:00:00.000Z"): GameResult => ({ gameId, score: stars * 100, difficulty: "Beginner", completionStatus: "completed", completedAt, stars, maxStars: 3 });

describe("the migration table", () => {
  it("accounts for every entry of the inventory", () => {
    expect([inventory.length, rows("Merge").length, rows("Convert").length, rows("Rebuild").length]).toEqual([156, 60, 20, 74]);
    for (const row of rows("Merge")) {
      expect(PLANNED_MIGRATIONS.merged[row.id], row.id).toMatchObject({ title: row.title, to: targetId(row.target) });
    }
    for (const row of rows("Convert")) expect(PLANNED_MIGRATIONS.converted[row.id], row.id).toBeDefined();
    // A rebuilt game keeps its id. One that still lives in a world also needs its old address forwarded.
    const worldRebuilds = rows("Rebuild").filter((row) => row.links[0]!.startsWith("/worlds/")).map((row) => row.id);
    expect(Object.keys(PLANNED_MIGRATIONS.rebuilt).sort()).toEqual(worldRebuilds.sort());
  });

  it("holds as pending only what has not shipped", () => {
    for (const id of Object.keys(PENDING_MERGES)) {
      expect(MIGRATIONS.merged[id], id).toBeUndefined();
      expect(replacementPath(id), id).toBeNull();
    }
    for (const id of Object.keys(PENDING_REBUILDS)) expect(GAMES_3D[id], `${id} is not in 3D yet`).toBeUndefined();
  });

  it("never points at a game that is itself replaced, and keeps arcade levels in range", () => {
    for (const [id, merged] of Object.entries(PLANNED_MIGRATIONS.merged)) {
      expect(replacementPath(merged.to, PLANNED_MIGRATIONS), id).toBeNull();
      // A rebuilt target has at least ten levels (PRD §5.5), even where its 2D version still has fewer.
      const levels = Math.max(10, ARCADE_GAMES.find((game) => game.id === merged.to)?.levelCount ?? 0);
      if (merged.level) for (let level = 0; level < 10; level += 1) expect(merged.level(level), id).toBeLessThan(levels);
    }
  });

  it("forwards every old address of every replaced game", () => {
    const links = new Map(retiredWorldLinks(PLANNED_MIGRATIONS));
    for (const row of inventory.filter((item) => item.outcome === "Merge" || item.outcome === "Convert" || PLANNED_MIGRATIONS.rebuilt[item.id])) {
      const to = replacementPath(row.id, PLANNED_MIGRATIONS) ?? `/games/${row.id}`;
      for (const link of row.links) {
        if (link.startsWith("/games/")) expect(replacementPath(row.id, PLANNED_MIGRATIONS), link).toBe(to);
        else expect(links.get(link.slice(1)), link).toBe(to);
      }
    }
    expect(new Set(retiredWorldLinks(PLANNED_MIGRATIONS).map(([from]) => from)).size).toBe(links.size);
  });
});

describe("old progress read through the mapping", () => {
  it("counts levels and stars in the new game without changing a stored record", () => {
    const stored = [result("tank-duel@1", 1), result("projectile-master-arcade@1", 3), result("projectile-master-arcade@4", 2), result("balance-challenge", 3)];
    const copy = structuredClone(stored);
    const read = upgradeResults(stored, PLANNED_MIGRATIONS);
    expect(summarizeArcadeGame(read, "tank-duel", 10)).toMatchObject({ levelsWon: 2, totalStars: 5 });
    expect(summarizeArcadeGame(read, "projectile-master-arcade", 10).totalStars).toBe(5);
    expect(read).toContainEqual(result("balance-challenge", 3));
    expect(stored).toEqual(copy);
  });

  it("offers to continue only sessions whose game still exists", () => {
    const sessions = ["moon-landing", "race-simulator", "mini-golf-planet", "balance-challenge", "circuit-builder", "snooker"].map((gameId) => ({ gameId, savedAt: "2026-11-01T10:00:00.000Z", data: {} }));
    expect(resumableSessions(sessions).map((session) => session.gameId)).toEqual(["balance-challenge", "circuit-builder", "snooker"]);
    expect(resumableSessions(sessions, PLANNED_MIGRATIONS).map((session) => session.gameId)).toEqual(["snooker"]);
  });

  it("leaves the sessions of replaced games in storage", async () => {
    const repository = new MemoryProgressRepository();
    await repository.saveSession({ gameId: "moon-landing", savedAt: "2026-11-01T10:00:00.000Z", data: {} });
    expect(await createProgressStore(repository).getState().listSessions()).toEqual([]);
    expect(await repository.listSessions()).toHaveLength(1);
  });

  it("counts a merged level once in challenges about how much was played", () => {
    const levelResults = upgradeResults([result("magnetic-maze-arcade@1"), result("magnetic-maze-arcade@2")]);
    const context = { results: [], experiments: [], levelResults };
    const explorer = CHALLENGES.find((challenge) => challenge.requirement.kind === "arcade-levels")!;
    expect(levelResults).toHaveLength(4);
    expect(isChallengeComplete(explorer, context)).toBe(false);
    expect(isChallengeComplete(explorer, { ...context, levelResults: upgradeResults([...levelResults.slice(0, 2), result("light-up-the-city@1")]) })).toBe(true);
  });

  it("maps records that arrive by sync, and sends back only what was really stored", async () => {
    const repository = new MemoryProgressRepository();
    const store = createProgressStore(repository);
    await store.getState().hydrate();
    const remote: ProgressExport = {
      results: [result("magnetic-maze-arcade@3", 2), result("mini-golf-planet@1")],
      experiments: [],
      achievements: [{ achievementId: "gravity-master", title: "Gravity Master", description: "", unlockedAt: "2026-11-01T10:00:00.000Z" }],
    };
    const pushed: ProgressExport[] = [];
    const sync = createSyncManager(repository, { pull: async () => remote, push: async (data) => void pushed.push(data) }, () => true, { onMerged: () => store.getState().reload() });
    await sync.sync();
    await sync.sync();
    const { levelResults, achievements } = store.getState();
    expect(summarizeArcadeGame(levelResults, "magnetic-pull", 20).bestStars[2]).toBe(2);
    expect(summarizeArcadeGame(levelResults, "mini-golf", 18).won[0]).toBe(true);
    expect(achievements.map((item) => item.achievementId)).toContain("gravity-master");
    expect(pushed.at(-1)!.results).toEqual(remote.results);
    expect(await repository.listGameResults()).toEqual(remote.results);
  });
});

describe("achievements, challenges and stickers", () => {
  /** Everything that can be played today, finished perfectly. */
  const everything = [...new Set([...getPlayableGameIds(), ...ARCADE_GAMES.map((game) => game.id)])].map((id) => result(id));
  const perfect = everything.map((item) => ({ ...item, score: 100_000 }));

  it("leaves every achievement about games still earnable", () => {
    const aboutGames = ACHIEVEMENTS.filter((item) => !["particle-explorer", "lab-notebook", "lab-explorer", "thought-explorer", "good-predictor"].includes(item.id));
    expect(aboutGames.length).toBeGreaterThan(PHYSICS_WORLDS.length);
    for (const achievement of aboutGames) {
      expect(achievement.isUnlocked({ results: perfect, experiments: [], playableGameIds: getPlayableGameIds() }), achievement.id).toBe(true);
    }
  });

  it("leaves every challenge set in a game pointing at a game that exists", () => {
    for (const { id, requirement, path } of CHALLENGES) {
      if (requirement.kind === "game-score" || requirement.kind === "game-level") expect(replacementPath(requirement.gameId), id).toBeNull();
      const linked = /^\/games\/([^/]+)/.exec(path)?.[1];
      if (linked) expect(replacementPath(linked), id).toBeNull();
    }
  });

  it("keeps a sticker page for every merged arcade game, and has the stickers of those still to merge", () => {
    for (const [id, merged] of Object.entries(MIGRATIONS.merged)) {
      if (merged.level) expect(RETIRED_STICKER_PAGES.some((page) => page.id === id), id).toBe(true);
    }
    for (const [id, merged] of Object.entries(PENDING_MERGES)) {
      if (merged.level) expect(ARCADE_GAMES.find((game) => game.id === id)?.stickers.length, id).toBeGreaterThan(0);
    }
  });
});
