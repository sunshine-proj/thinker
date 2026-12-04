import type { GameResult } from "../../types/progress";
import { MERGED_GAMES } from "./mergedGames";

/**
 * Progress in the Games arcade (ROADMAP task 174), derived from stored game results.
 *
 * Every won level is saved as an ordinary GameResult whose game id is `<game>@<level>`
 * (level numbers start at 1). A skipped level is saved the same way with the status
 * "abandoned" and no stars. Because these are ordinary results, they are stored in
 * IndexedDB and synced exactly like other progress. The store keeps them apart from
 * whole-game results, so they never count as extra "games" in totals or achievements.
 */

const SEPARATOR = "@";

export function levelResultId(gameId: string, levelIndex: number): string {
  if (!gameId.trim() || gameId.includes(SEPARATOR)) {
    throw new RangeError("An arcade game id must be non-empty and must not contain '@'.");
  }
  if (!Number.isInteger(levelIndex) || levelIndex < 0) {
    throw new RangeError("levelIndex must be a whole number from 0.");
  }
  return `${gameId}${SEPARATOR}${levelIndex + 1}`;
}

/** The game and zero-based level of a level result id, or null for any other id. */
export function parseLevelResultId(id: string): { readonly gameId: string; readonly levelIndex: number } | null {
  const match = /^([^@]+)@([1-9]\d*)$/.exec(id);
  return match ? { gameId: match[1] as string, levelIndex: Number(match[2]) - 1 } : null;
}

/** Games replaced by a rebuilt version with the same first levels (PRD §5.8): old id → new id. */
export const REPLACED_GAMES: Readonly<Record<string, string>> = Object.freeze({ "mini-golf-planet": "mini-golf" });

/**
 * Reads a stored result of a replaced game as a result of its replacement. Stored records are left as they are (they
 * are immutable and synced), so this is applied each time they are loaded.
 */
export function upgradeResult(result: GameResult): GameResult {
  const [gameId = "", ...level] = result.gameId.split(SEPARATOR);
  const replacement = REPLACED_GAMES[gameId];
  return replacement ? { ...result, gameId: [replacement, ...level].join(SEPARATOR) } : result;
}

/** Everything stored, as the app reads it: renamed games renamed, and merged games' levels also counted in the new game. */
export function upgradeResults(results: readonly GameResult[]): GameResult[] {
  const upgraded = results.map(upgradeResult);
  const copies = upgraded.flatMap((result) => {
    const parsed = parseLevelResultId(result.gameId);
    const merged = parsed ? MERGED_GAMES[parsed.gameId] : undefined;
    return parsed && merged?.level ? [{ ...result, gameId: levelResultId(merged.to, merged.level(parsed.levelIndex)) }] : [];
  });
  return [...upgraded, ...copies];
}

export const isLevelResult = (result: Pick<GameResult, "gameId">): boolean => parseLevelResultId(result.gameId) !== null;

export interface ArcadeGameProgress {
  /** Best stars per level; 0 when the level has not been won. */
  readonly bestStars: readonly number[];
  readonly won: readonly boolean[];
  readonly skipped: readonly boolean[];
  /** A level is open when it is the first one or the level before it was won or skipped. */
  readonly unlocked: readonly boolean[];
  readonly levelsWon: number;
  readonly totalStars: number;
  readonly maxStars: number;
  /** ISO time of the latest level result, or null when the game was never played. */
  readonly lastPlayed: string | null;
}

export const MAX_LEVEL_STARS = 3;

export function summarizeArcadeGame(levelResults: readonly GameResult[], gameId: string, levelCount: number): ArcadeGameProgress {
  if (!Number.isInteger(levelCount) || levelCount < 1) {
    throw new RangeError("levelCount must be a whole number of at least 1.");
  }
  const bestStars = Array.from({ length: levelCount }, () => 0);
  const won = Array.from({ length: levelCount }, () => false);
  const skipped = Array.from({ length: levelCount }, () => false);
  let lastPlayed: string | null = null;
  for (const result of levelResults) {
    const parsed = parseLevelResultId(result.gameId);
    if (!parsed || parsed.gameId !== gameId || parsed.levelIndex >= levelCount) {
      continue;
    }
    if (result.completionStatus === "completed") {
      won[parsed.levelIndex] = true;
      bestStars[parsed.levelIndex] = Math.max(bestStars[parsed.levelIndex] as number, Math.min(MAX_LEVEL_STARS, result.stars ?? 1));
    } else {
      skipped[parsed.levelIndex] = true;
    }
    if (lastPlayed === null || Date.parse(result.completedAt) > Date.parse(lastPlayed)) {
      lastPlayed = result.completedAt;
    }
  }
  const unlocked = won.map((_, index) => index === 0 || won[index - 1] === true || skipped[index - 1] === true);
  return {
    bestStars,
    won,
    skipped,
    unlocked,
    levelsWon: won.filter(Boolean).length,
    totalStars: bestStars.reduce((sum, stars) => sum + stars, 0),
    maxStars: levelCount * MAX_LEVEL_STARS,
    lastPlayed,
  };
}

/** After this many lost tries in a row on one level, the player may skip it. */
export const TRIES_BEFORE_SKIP = 3;

export const canSkipLevel = (failedTries: number, levelIndex: number, levelCount: number): boolean =>
  failedTries >= TRIES_BEFORE_SKIP && levelIndex < levelCount - 1;

/** How a sticker is earned. Kept as data, so the sticker album never loads game code. */
export type StickerRule =
  | { readonly kind: "levels-won"; readonly count: number }
  | { readonly kind: "all-levels" }
  | { readonly kind: "stars"; readonly count: number }
  | { readonly kind: "all-stars" };

export interface StickerDefinition {
  readonly id: string;
  readonly title: string;
  /** What to do to earn it, in a few words a 7-year-old can read. */
  readonly hint: string;
  readonly rule: StickerRule;
}

export function isStickerEarned(rule: StickerRule, progress: ArcadeGameProgress): boolean {
  switch (rule.kind) {
    case "levels-won":
      return progress.levelsWon >= rule.count;
    case "all-levels":
      return progress.levelsWon === progress.won.length;
    case "stars":
      return progress.totalStars >= rule.count;
    case "all-stars":
      return progress.totalStars === progress.maxStars;
  }
}
