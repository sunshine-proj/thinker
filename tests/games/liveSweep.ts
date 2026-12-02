import { runLiveGame } from "../../src/game-engine/live/liveModel";
import type { LiveGameDefinition } from "../../src/game-engine/live/liveTypes";

/** Values from 0 to `to` (inclusive) in steps of `step`, rounded to the step's decimals. */
export const range = (from: number, to: number, step: number): number[] => {
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  const out: number[] = [];
  for (let v = from; v <= to + step / 2; v += step) out.push(Number(v.toFixed(digits)));
  return out;
};

/**
 * Tries every combination of the given lever settings, pressing `action` once at the start, and returns the first
 * that wins the level (or null). Used to check that every level of a one-shot game can be won.
 */
export function sweepForWin<State>(definition: LiveGameDefinition<State>, level: number, grids: Readonly<Record<string, readonly number[]>>, action: string, seconds: number): Record<string, number> | null {
  const keys = Object.keys(grids);
  const pick = (index: number, chosen: Record<string, number>): Record<string, number> | null => {
    if (index === keys.length) {
      const result = runLiveGame(definition, level, (t) => ({ values: chosen, press: t === 0 ? [action] : [] }), seconds);
      return result.verdict.status === "won" ? chosen : null;
    }
    for (const value of grids[keys[index]!]!) {
      const found = pick(index + 1, { ...chosen, [keys[index]!]: value });
      if (found) return found;
    }
    return null;
  };
  return pick(0, {});
}
