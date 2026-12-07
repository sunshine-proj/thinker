import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { calculateReboundHeight, calculateRestitution } from "../../../physics/mechanics";

/** The bounce of the ball, from the round game this one now includes (ROADMAP task 316). */
export const DROP = 1.8;
export const REBOUND = 1.2;

export const BOUNCE_CASES: readonly TuneCase[] = Object.freeze<TuneCase[]>([
  {
    id: "the-bounce-test",
    title: "The bounce test",
    goal: `A match ball dropped from ${DROP} m should come back up to ${REBOUND} m. Set the ball's bounciness (restitution) and drop it.`,
    knobs: { value: { minimum: 0.5, maximum: 0.99, step: 0.005, drag: { x: 0.001 }, keys: [["softer", "harder", 0.005], ["flatter", "steeper", 0.05]] } },
    start: { value: 0.6 },
    answer: Math.round(calculateRestitution(DROP, REBOUND) / 0.005) * 0.005,
    text: (value) => `Restitution ${value.toFixed(3)}`,
    judge(value) {
      const height = calculateReboundHeight(DROP, value);
      if (Math.abs(value - calculateRestitution(DROP, REBOUND)) <= 0.02) return { ok: true, message: `Match ball: it came back to ${height.toFixed(2)} m.` };
      return { ok: false, message: `It came back to ${height.toFixed(2)} m: ${height > REBOUND ? "too bouncy, let some air out" : "too flat, pump it up"}.` };
    },
    explain: (value) => [
      { label: "Rebound e² h", value: `${calculateReboundHeight(DROP, value).toFixed(2)} m` },
      { label: "Needed e = √(rebound / drop)", value: calculateRestitution(DROP, REBOUND).toFixed(3) },
    ],
  },
  {
    id: "the-second-bounce",
    title: "The second bounce",
    goal: `The same ball falls from ${DROP} m and first bounces to ${REBOUND} m. Put the marker where the second bounce will reach.`,
    knobs: { value: { minimum: 0.1, maximum: 1.5, step: 0.01, drag: { y: 0.005 }, keys: [["softer", "harder", 0.01], ["flatter", "steeper", 0.1]] } },
    start: { value: 1.2 },
    answer: Math.round(calculateReboundHeight(REBOUND, calculateRestitution(DROP, REBOUND)) * 100) / 100,
    text: (value) => `Marker at ${value.toFixed(2)} m`,
    judge(value) {
      const truth = calculateReboundHeight(REBOUND, calculateRestitution(DROP, REBOUND));
      if (Math.abs(value - truth) <= 0.04) return { ok: true, message: `Spot on: the second bounce reaches ${truth.toFixed(2)} m, the same fraction again.` };
      return { ok: false, message: `The ball went ${truth > value ? "higher" : "less high"} than your marker.` };
    },
    explain: () => [
      { label: "Each bounce keeps", value: `${((REBOUND / DROP) * 100).toFixed(0)} % of the height (e²)` },
      { label: "Second bounce", value: `${calculateReboundHeight(REBOUND, calculateRestitution(DROP, REBOUND)).toFixed(2)} m` },
    ],
  },
]);
