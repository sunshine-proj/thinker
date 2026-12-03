import type { Skill } from "../types";

/**
 * The computer opponent (ROADMAP task 242). It plays by the game's own physics: it tries candidate shots with the same
 * step functions the player's shot uses, keeps the best, and then aims it with an error that depends on its skill. The
 * search is spread over many fixed steps so the game never freezes, and everything is seeded, so a match replays the
 * same way in tests. It gets no help the physics does not give the player.
 */
export interface SkillProfile {
  readonly label: string;
  /** Standard deviation of the aim error, radians. */
  readonly aimError: number;
  /** Standard deviation of the power error, as a fraction of the chosen power. */
  readonly powerError: number;
  /** Share of the candidate shots it bothers to look at, 0–1. */
  readonly attention: number;
  /** Shortest time it "thinks", s, so the player can follow. */
  readonly thinkSeconds: number;
}

export const SKILLS: Readonly<Record<Skill, SkillProfile>> = Object.freeze({
  easy: { label: "Easy", aimError: 0.035, powerError: 0.1, attention: 0.35, thinkSeconds: 0.8 },
  medium: { label: "Medium", aimError: 0.012, powerError: 0.045, attention: 0.7, thinkSeconds: 0.8 },
  hard: { label: "Hard", aimError: 0.002, powerError: 0.01, attention: 1, thinkSeconds: 0.7 },
});

/** A repeatable number in [0, 1) from a whole-number seed. */
export function seeded(seed: number): number {
  let t = (Math.trunc(seed) + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A repeatable standard normal deviate (Box–Muller). */
export function seededNormal(seed: number): number {
  const u = Math.max(1e-12, seeded(seed * 2 + 1));
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * seeded(seed * 2 + 2));
}

export interface Search {
  readonly next: number;
  readonly best: number;
  readonly bestScore: number;
}

export const NEW_SEARCH: Search = Object.freeze({ next: 0, best: -1, bestScore: -Infinity });

/** Which candidates this skill looks at: an even spread over the list. */
export function considered(count: number, skill: Skill): readonly number[] {
  const take = Math.max(1, Math.round(count * SKILLS[skill].attention));
  return Array.from({ length: take }, (_, i) => Math.floor((i * count) / take));
}

/** Scores up to `budget` more candidates (higher is better). */
export function advanceSearch(search: Search, indices: readonly number[], score: (candidate: number) => number, budget: number): Search {
  let { next, best, bestScore } = search;
  for (let n = 0; n < budget && next < indices.length; n += 1, next += 1) {
    const value = score(indices[next]!);
    if (value > bestScore) {
      best = indices[next]!;
      bestScore = value;
    }
  }
  return { next, best, bestScore };
}

export const searchDone = (search: Search, indices: readonly number[]): boolean => search.next >= indices.length;

/** The chosen angle and power as this skill actually delivers them. */
export function aimWithError(angle: number, power: number, skill: Skill, seed: number): { readonly angle: number; readonly power: number } {
  const profile = SKILLS[skill];
  return { angle: angle + profile.aimError * seededNormal(seed), power: power * (1 + profile.powerError * seededNormal(seed + 7919)) };
}
