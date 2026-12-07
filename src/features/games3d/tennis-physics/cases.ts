import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { TENNIS_BALL, calculateBallTerminalSpeed, calculateReboundHeight, calculateRestitution } from "../../../physics/mechanics";

/** The ball itself: the bounce test and the terminal speed, from the round game this one now includes. */
export const DROP = 2.54;
export const LOW = 1.346;
export const HIGH = 1.473;
export const TENNIS_RESTITUTION = calculateRestitution(DROP, (LOW + HIGH) / 2);
const TERMINAL = calculateBallTerminalSpeed(TENNIS_BALL);

export const TENNIS_CASES: readonly TuneCase[] = Object.freeze<TuneCase[]>([
  {
    id: "the-bounce-test",
    title: "The bounce test",
    goal: `An approved ball dropped from ${DROP} m bounces back between ${LOW} m and ${HIGH} m. Set the ball's restitution and drop it.`,
    knobs: { value: { minimum: 0.5, maximum: 0.95, step: 0.005, drag: { x: 0.001 }, keys: [["softer", "harder", 0.005], ["flatter", "steeper", 0.05]] } },
    start: { value: 0.6 },
    answer: Math.round(TENNIS_RESTITUTION / 0.005) * 0.005,
    text: (value) => `Restitution ${value.toFixed(3)}`,
    judge(value) {
      const height = calculateReboundHeight(DROP, value);
      if (height >= LOW && height <= HIGH) return { ok: true, message: `Approved: it came back to ${height.toFixed(2)} m.` };
      return { ok: false, message: `It came back to ${height.toFixed(2)} m: ${height > HIGH ? "too lively" : "too dead"} for a match.` };
    },
    explain: (value) => [
      { label: "Rebound e² h", value: `${calculateReboundHeight(DROP, value).toFixed(3)} m` },
      { label: "Allowed", value: `${LOW}–${HIGH} m` },
    ],
  },
  {
    id: "terminal-speed",
    title: "Falling for ever",
    goal: "Drop a tennis ball from a very tall tower. Set the speed at which air drag will balance its weight, so it stops speeding up.",
    knobs: { value: { minimum: 5, maximum: 60, step: 0.2, drag: { x: 0.08 }, keys: [["softer", "harder", 0.2], ["flatter", "steeper", 2]] } },
    start: { value: 50 },
    answer: Math.round(TERMINAL * 5) / 5,
    text: (value) => `Speed ${value.toFixed(1)} m/s`,
    judge(value) {
      if (Math.abs(value - TERMINAL) <= 0.05 * TERMINAL) return { ok: true, message: `Right: drag equals weight at ${TERMINAL.toFixed(1)} m/s, and it falls no faster.` };
      return { ok: false, message: value > TERMINAL ? "At that speed drag beats weight, so the ball would slow down." : "At that speed weight still beats drag, so the ball keeps speeding up." };
    },
    explain: (value) => [
      { label: "Drag as a share of weight", value: `${((value / TERMINAL) ** 2 * 100).toFixed(0)} %` },
      { label: "Terminal speed √(2mg/ρCA)", value: `${TERMINAL.toFixed(1)} m/s` },
    ],
  },
]);
