import { describe, expect, it } from "vitest";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import {
  canSkipLevel,
  isLevelResult,
  isStickerEarned,
  levelResultId,
  parseLevelResultId,
  summarizeArcadeGame,
} from "../../src/game-engine/progression/arcadeProgress";
import {
  dailyChallengeDays,
  isChallengeComplete,
  isChallengeCompleteOnDay,
  selectDailyChallenge,
  toLocalDateKey,
  type ChallengeDefinition,
} from "../../src/game-engine/progression/challenges";
import type { GameResult } from "../../src/types/progress";

const level = (gameId: string, index: number, overrides: Partial<GameResult> = {}): GameResult => ({
  gameId: levelResultId(gameId, index),
  score: 300,
  difficulty: "Beginner",
  completionStatus: "completed",
  completedAt: "2026-11-20T10:00:00.000Z",
  stars: 3,
  maxStars: 3,
  ...overrides,
});

describe("arcade level results", () => {
  it("names a level result <game>@<level> and parses it back", () => {
    expect(levelResultId("kingfisher-dive", 0)).toBe("kingfisher-dive@1");
    expect(parseLevelResultId("kingfisher-dive@12")).toEqual({ gameId: "kingfisher-dive", levelIndex: 11 });
    expect(parseLevelResultId("kingfisher-dive")).toBeNull();
    expect(parseLevelResultId("kingfisher-dive@0")).toBeNull();
    expect(isLevelResult({ gameId: "tank-duel" })).toBe(false);
    expect(() => levelResultId("a@b", 0)).toThrow(RangeError);
    expect(() => levelResultId("game", -1)).toThrow(RangeError);
  });

  it("unlocks a level once the one before it is won or skipped, keeping the best stars", () => {
    const progress = summarizeArcadeGame(
      [
        level("g", 0, { stars: 1 }),
        level("g", 0, { stars: 3, completedAt: "2026-11-21T10:00:00.000Z" }),
        level("g", 1, { completionStatus: "abandoned", stars: 0 }),
        level("other", 3),
      ],
      "g",
      4,
    );
    expect(progress.bestStars).toEqual([3, 0, 0, 0]);
    expect(progress.won).toEqual([true, false, false, false]);
    expect(progress.skipped).toEqual([false, true, false, false]);
    expect(progress.unlocked).toEqual([true, true, true, false]);
    expect(progress.totalStars).toBe(3);
    expect(progress.maxStars).toBe(12);
    expect(progress.lastPlayed).toBe("2026-11-21T10:00:00.000Z");
    expect(summarizeArcadeGame([], "g", 3).unlocked).toEqual([true, false, false]);
    expect(() => summarizeArcadeGame([], "g", 0)).toThrow(RangeError);
  });

  it("offers a skip after three lost tries, but never on the last level", () => {
    expect(canSkipLevel(2, 0, 5)).toBe(false);
    expect(canSkipLevel(3, 0, 5)).toBe(true);
    expect(canSkipLevel(9, 4, 5)).toBe(false);
  });

  it("earns stickers by levels won, stars and full sets", () => {
    const partial = summarizeArcadeGame([level("g", 0, { stars: 2 }), level("g", 1, { stars: 3 })], "g", 3);
    expect(isStickerEarned({ kind: "levels-won", count: 1 }, partial)).toBe(true);
    expect(isStickerEarned({ kind: "levels-won", count: 3 }, partial)).toBe(false);
    expect(isStickerEarned({ kind: "stars", count: 5 }, partial)).toBe(true);
    expect(isStickerEarned({ kind: "all-levels" }, partial)).toBe(false);
    const full = summarizeArcadeGame([0, 1, 2].map((index) => level("g", index)), "g", 3);
    expect(isStickerEarned({ kind: "all-levels" }, full)).toBe(true);
    expect(isStickerEarned({ kind: "all-stars" }, full)).toBe(true);
  });
});

describe("arcade daily challenge and daily stickers", () => {
  const arcadeChallenge = CHALLENGES.find((challenge) => challenge.id === "arcade-explorer") as ChallengeDefinition;

  it("counts won arcade levels, not skipped ones", () => {
    const levelResults = [level("g", 0), level("g", 1), level("g", 2, { completionStatus: "abandoned" })];
    expect(isChallengeComplete(arcadeChallenge, { results: [], experiments: [], levelResults })).toBe(false);
    levelResults.push(level("g", 3));
    expect(isChallengeComplete(arcadeChallenge, { results: [], experiments: [], levelResults })).toBe(true);
    expect(isChallengeCompleteOnDay(arcadeChallenge, { results: [], experiments: [], levelResults }, toLocalDateKey(new Date("2026-11-20T10:00:00.000Z")))).toBe(true);
    expect(isChallengeCompleteOnDay(arcadeChallenge, { results: [], experiments: [], levelResults }, "2026-11-25")).toBe(false);
  });

  it("lists every day the daily challenge was done, from the first activity to today", () => {
    const tour: ChallengeDefinition = { id: "tour", title: "Tour", description: "Any game", requirement: { kind: "any-game" }, path: "/" };
    const game = (iso: string): GameResult => ({ gameId: "tank-duel", score: 100, difficulty: "Beginner", completionStatus: "completed", completedAt: iso });
    const now = new Date(2026, 10, 30, 18);
    const days = dailyChallengeDays([tour], { results: [game(new Date(2026, 10, 25, 9).toISOString()), game(new Date(2026, 10, 28, 20).toISOString())], experiments: [] }, now);
    expect(days).toEqual(["2026-11-25", "2026-11-28"]);
    expect(dailyChallengeDays([tour], { results: [], experiments: [] }, now)).toEqual([]);
  });

  it("only counts a day when that day's own challenge was met", () => {
    const arcadeDay = Array.from({ length: CHALLENGES.length }, (_, offset) => new Date(2026, 10, 1 + offset, 12)).find(
      (day) => selectDailyChallenge(CHALLENGES, day).id === "arcade-explorer",
    ) as Date;
    const nextDay = new Date(arcadeDay.getFullYear(), arcadeDay.getMonth(), arcadeDay.getDate() + 1, 12);
    const wins = (day: Date) => [0, 1, 2].map((index) => level("g", index, { completedAt: day.toISOString() }));
    // Three arcade wins on the arcade challenge's day earn its sticker…
    expect(dailyChallengeDays(CHALLENGES, { results: [], experiments: [], levelResults: wins(arcadeDay) }, nextDay)).toEqual([toLocalDateKey(arcadeDay)]);
    // …but not on a day with a different challenge.
    expect(dailyChallengeDays(CHALLENGES, { results: [], experiments: [], levelResults: wins(nextDay) }, nextDay)).toEqual([]);
  });
});
