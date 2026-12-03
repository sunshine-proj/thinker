import type { GameDifficulty, GameResult } from "../../types/progress";
import { isStickerEarned, levelResultId, summarizeArcadeGame, type StickerDefinition } from "./arcadeProgress";

/** Level bookkeeping shared by the 2D arcade shell and the 3D game shell. */

export function difficultyOfLevel(level: number, count: number): GameDifficulty {
  const third = level / Math.max(1, count);
  return third < 1 / 3 ? "Beginner" : third < 2 / 3 ? "Intermediate" : "Advanced";
}

/** The record saved for a won (stars 1–3) or skipped (stars 0) level. */
export function levelRecord(gameId: string, level: number, levelCount: number, stars: number, completedAt: string): GameResult {
  return {
    gameId: levelResultId(gameId, level),
    score: stars * 100,
    difficulty: difficultyOfLevel(level, levelCount),
    completionStatus: stars > 0 ? "completed" : "abandoned",
    completedAt,
    stars,
    maxStars: 3,
  };
}

/**
 * Saves a won level, and the whole game once every level is won. `before` is the level results stored so far.
 */
export function recordLevelWin(
  record: (result: GameResult) => Promise<void>,
  before: readonly GameResult[],
  gameId: string,
  level: number,
  levelCount: number,
  stars: number,
  completedAt: string,
): Promise<void> {
  const result = levelRecord(gameId, level, levelCount, stars, completedAt);
  const after = summarizeArcadeGame([...before, result], gameId, levelCount);
  return record(result).then(() =>
    after.levelsWon === levelCount
      ? record({ gameId, score: after.totalStars * 100, difficulty: "Advanced", completionStatus: "completed", completedAt, stars: after.totalStars, maxStars: after.maxStars })
      : undefined,
  );
}

/** Stickers that winning this level with these stars adds to the album. */
export function stickersFromWin(stickers: readonly StickerDefinition[], resultsBefore: readonly GameResult[], gameId: string, level: number, levelCount: number, stars: number): readonly StickerDefinition[] {
  const before = summarizeArcadeGame(resultsBefore, gameId, levelCount);
  const after = summarizeArcadeGame([...resultsBefore, levelRecord(gameId, level, levelCount, stars, "1970-01-01T00:00:00.000Z")], gameId, levelCount);
  return stickers.filter((sticker) => isStickerEarned(sticker.rule, after) && !isStickerEarned(sticker.rule, before));
}
