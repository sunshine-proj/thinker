import type { Skill } from "../types";

/** Wins and losses against the computer, kept on this device. Matches are for fun: they add no level progress. */
export interface Tally {
  readonly wins: number;
  readonly losses: number;
}

const key = (gameId: string) => `physics-playground.matches.${gameId}`;
const count = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

export function readTally(gameId: string, skill: Skill): Tally {
  try {
    const all = JSON.parse(localStorage.getItem(key(gameId)) ?? "{}") as Record<string, Partial<Tally>>;
    return { wins: count(all?.[skill]?.wins), losses: count(all?.[skill]?.losses) };
  } catch {
    return { wins: 0, losses: 0 };
  }
}

export function addResult(gameId: string, skill: Skill, won: boolean): Tally {
  const before = readTally(gameId, skill);
  const next = { wins: before.wins + (won ? 1 : 0), losses: before.losses + (won ? 0 : 1) };
  try {
    const all = JSON.parse(localStorage.getItem(key(gameId)) ?? "{}") as Record<string, Tally>;
    localStorage.setItem(key(gameId), JSON.stringify({ ...all, [skill]: next }));
  } catch {
    // Kept only for this page view.
  }
  return next;
}
