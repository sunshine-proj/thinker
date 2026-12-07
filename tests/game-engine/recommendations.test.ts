import { describe, expect, it } from "vitest";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import {
  continueLearning,
  featuredExperiment,
  playedGameIds,
  recentActivities,
  recommendGames,
} from "../../src/game-engine/progression/recommendations";
import type { GameResult } from "../../src/types/progress";

const result = (gameId: string, completedAt: string, score = 200): GameResult => ({
  gameId, score, difficulty: "Beginner", completionStatus: "completed", completedAt,
});

describe("continue learning", () => {
  const session = (gameId: string, savedAt: string) => ({ gameId, savedAt, data: {} });

  it("lists saved matches and unfinished games, newest first, each once", () => {
    const items = continueLearning(
      [session("snooker", "2026-11-02T10:00:00.000Z"), session("unknown-game", "2026-11-09T10:00:00.000Z")],
      [result("roller-coaster@1", "2026-11-03T10:00:00.000Z"), result("roller-coaster@2", "2026-11-04T10:00:00.000Z"), result("snooker@1", "2026-11-01T10:00:00.000Z")],
      [],
      findCatalogEntry,
    );
    expect(items.map((item) => [item.entry.id, item.kind])).toEqual([["roller-coaster", "levels"], ["snooker", "match"]]);
  });

  it("leaves out games whose every level is won, and games that were replaced", () => {
    const items = continueLearning(
      [],
      [result("roller-coaster@1", "2026-11-03T10:00:00.000Z"), result("moon-landing-arcade@1", "2026-11-04T10:00:00.000Z")],
      [result("roller-coaster", "2026-11-05T10:00:00.000Z")],
      findCatalogEntry,
    );
    expect(items).toEqual([]);
  });

  it("counts a game with only some levels won as played", () => {
    expect([...playedGameIds([result("tank-duel", "x")], [result("snooker@2", "x")])].sort()).toEqual(["snooker", "tank-duel"]);
  });
});

describe("recommended games", () => {
  const worldOf = (id: string) => PHYSICS_WORLDS.find((world) => world.entries.some((entry) => entry.id === id))?.id;

  it("suggests the easiest game of each unexplored world for a new learner", () => {
    const picks = recommendGames(new Set(), PHYSICS_WORLDS);
    expect(picks).toHaveLength(3);
    expect(picks.every((entry) => entry.kind === "game")).toBe(true);
    expect(picks.map((entry) => worldOf(entry.id))).toEqual(["mechanics", "electromagnetism", "optics"]);
    expect(picks[0]?.difficulty).toBe("Beginner");
  });

  it("skips worlds the learner has already played", () => {
    const picks = recommendGames(new Set(["roller-coaster"]), PHYSICS_WORLDS);
    expect(picks.some((entry) => worldOf(entry.id) === "mechanics")).toBe(false);
  });

  it("falls back to any unplayed game and never suggests a played one", () => {
    const allButOne = PHYSICS_WORLDS.flatMap((world) => world.entries)
      .filter((entry) => entry.kind === "game")
      .slice(1)
      .map((entry) => entry.id);
    const picks = recommendGames(new Set(allButOne), PHYSICS_WORLDS);
    expect(picks).toHaveLength(1);
    expect(allButOne.includes(picks[0]!.id)).toBe(false);
  });
});

describe("featured experiment", () => {
  const labs = PHYSICS_WORLDS.flatMap((world) => world.entries).filter((entry) => entry.kind === "experiment");

  it("is stable within a day and rotates through every lab", () => {
    const morning = featuredExperiment(labs, new Date(2026, 10, 19, 8));
    expect(featuredExperiment(labs, new Date(2026, 10, 19, 22))).toBe(morning);
    const seen = new Set(Array.from({ length: labs.length }, (_, i) => featuredExperiment(labs, new Date(2026, 10, 1 + i))?.id));
    expect(seen.size).toBe(labs.length);
    expect(featuredExperiment([], new Date())).toBeUndefined();
  });
});

describe("recent activities", () => {
  it("merges completed games and finished thought experiments, newest first", () => {
    const recent = recentActivities(
      [result("laser-maze", "2026-11-01T10:00:00.000Z", 250), { ...result("roller-coaster", "2026-11-03T10:00:00.000Z"), completionStatus: "abandoned" }],
      [{ id: "two-moons:variation", activityId: "two-moons", activityKind: "thought-experiment", questionId: "variation", answer: "x", correct: true, recordedAt: "2026-11-02T10:00:00.000Z" }],
      findCatalogEntry,
      (id) => (id === "two-moons" ? { title: "What if Earth had two moons?" } : undefined),
    );
    expect(recent.map((activity) => activity.title)).toEqual(["What if Earth had two moons?", "Laser Maze"]);
    expect(recent[1]?.detail).toBe("250 points");
  });
});
