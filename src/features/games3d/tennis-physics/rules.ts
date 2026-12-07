import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState, type TuneCase } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { TENNIS_BALL, simulateBallFlight } from "../../../physics/mechanics";
import { TENNIS_CASES, TENNIS_RESTITUTION } from "./cases";

/**
 * Tennis Physics (ROADMAP task 316): drag to set how fast and how steeply you hit, then play serves and rallies. Each
 * ball flies with gravity and air drag and bounces with the restitution of a real tennis ball.
 */
export const NET_X = 11.89;
export const NET_HEIGHT = 0.914;
export const SERVICE_LINE = 18.29;
export const BASELINE = 23.77;

export interface Stroke {
  /** Where the racket meets the ball, m from your baseline and above the court. */
  readonly at: number;
  readonly height: number;
  /** Fixed by the level, or null when you set it. */
  readonly speed: number | null;
  readonly angle: number | null;
  /** Where the ball must first land, m from your baseline. */
  readonly land: readonly [number, number];
  /** An opponent at the net: pass above this height there. */
  readonly over?: { readonly x: number; readonly height: number };
  /** After the bounce the ball must still be this high at the far baseline, m. */
  readonly kick?: number;
  /** False on the airless practice court. */
  readonly air?: boolean;
}

export interface Point {
  readonly title: string;
  readonly goal: string;
  readonly strokes: readonly Stroke[];
}

const serve = (land: readonly [number, number], speed: number | null, angle: number | null): Stroke => ({ at: 0, height: 2.6, speed, angle, land });
const drive = (land: readonly [number, number], extra: Partial<Stroke> = {}): Stroke => ({ at: 0, height: 1, speed: null, angle: null, land, ...extra });

export const POINTS: readonly (Point & { readonly id: string })[] = Object.freeze([
  { id: "the-flat-serve", title: "The flat serve", goal: "Serve from 2.6 m at 6° downwards. Set the speed so the ball lands on the service line, 18.29 m away.", strokes: [serve([17.79, 18.79], null, -6)] },
  { id: "aim-the-serve", title: "Aim the serve", goal: "Your arm swings at 45 m/s. Set the angle so the ball clears the net and lands in the service box.", strokes: [serve([16.5, SERVICE_LINE], 45, null)] },
  { id: "second-serve", title: "Second serve", goal: "Play safe with a slower 30 m/s serve. Find the angle that drops it into the box.", strokes: [serve([16.5, SERVICE_LINE], 30, null)] },
  { id: "baseline-drive", title: "Baseline drive", goal: "A forehand from 1 m, hit 8° upwards. How hard, to land it deep near the far baseline?", strokes: [drive([21.5, BASELINE], { angle: 8 })] },
  { id: "drop-shot", title: "Drop shot", goal: "Just over the net: land the ball between 12.2 m and 14 m.", strokes: [drive([12.2, 14])] },
  { id: "no-air", title: "The airless court", goal: "The flat serve again, on a court with no air. Without drag, how much slower must you hit?", strokes: [{ ...serve([17.79, 18.79], null, -6), air: false }] },
  { id: "the-lob", title: "The lob", goal: "Your opponent waits at the net. Lob 3.5 m over their racket, and still land inside the court.", strokes: [drive([19, BASELINE], { over: { x: 14, height: 3.5 } })] },
  { id: "kick-it-high", title: "Kick it high", goal: "Land before 21 m and make the bounce still 1 m high at the far baseline.", strokes: [drive([17, 21], { kick: 1 })] },
  { id: "the-rally", title: "The rally", goal: "Three shots in a row: deep, short, then over the net player.", strokes: [drive([20.5, BASELINE]), { ...drive([12.2, 15]), at: 1, height: 0.8 }, { ...drive([19, BASELINE], { over: { x: 14, height: 3 } }), at: 3, height: 1.2 }] },
  { id: "match-point", title: "Match point", goal: "Five shots to win: serve, drive, smash, drop shot and a winning lob.", strokes: [serve([16.5, SERVICE_LINE], null, null), drive([21, BASELINE]), { at: 5, height: 2.8, speed: null, angle: null, land: [14, 17], kick: 1.2 }, { ...drive([12.2, 15]), at: 2, height: 0.6 }, { ...drive([20, BASELINE], { over: { x: 14, height: 3.5 } }), at: 1 }] },
]);

export const pointOf = (level: number) => POINTS[Math.min(POINTS.length - 1, Math.max(0, level))]!;
export const caseOf = (level: number): TuneCase | null => TENNIS_CASES[level - POINTS.length] ?? null;
/** Spare balls for a level. */
export const SPARE_BALLS = 4;
export const ballsFor = (level: number) => pointOf(level).strokes.length + SPARE_BALLS;

type Spot = { readonly x: number; readonly y: number };

export interface Shot {
  /** The flight and, if it clears everything, the first bounce, every 0.02 s: m from your baseline and above the court. */
  readonly path: readonly Spot[];
  /** Index in the path where the ball first lands. */
  readonly landed: number;
  readonly ok: boolean;
  readonly message: string;
}

/** The height of the path where it crosses x, or null if it never gets there. */
function heightAt(path: readonly Spot[], x: number): number | null {
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    if (a.x <= x && b.x >= x && b.x > a.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  }
  return null;
}

export function playStroke(stroke: Stroke, speed: number, angle: number): Shot {
  const air = stroke.air !== false;
  const flight = simulateBallFlight(TENNIS_BALL, { speed, angleDegrees: angle, height: stroke.height }, air);
  const path = flight.points.map((p) => ({ x: stroke.at + p.x, y: p.y }));
  const stop = (x: number, message: string): Shot => {
    const cut = path.filter((p) => p.x < x);
    const end = { x, y: heightAt(path, x) ?? 0 };
    return { path: [...cut, end], landed: cut.length, ok: false, message };
  };
  const net = heightAt(path, NET_X);
  if (net !== null && net < NET_HEIGHT) return stop(NET_X, `Into the net: the ball was ${(net * 100).toFixed(0)} cm up, and the net is 91 cm.`);
  if (stroke.over) {
    const height = heightAt(path, stroke.over.x);
    if (height !== null && height < stroke.over.height) return stop(stroke.over.x, `Volleyed back! It was only ${height.toFixed(1)} m up at the net player.`);
  }
  const landing = stroke.at + flight.range;
  // The bounce keeps the sideways speed and a fraction of the vertical speed.
  const before = path[path.length - 2]!;
  const touch = path[path.length - 1]!;
  const slope = Math.atan2(before.y - touch.y, touch.x - before.x);
  const across = flight.landingSpeed * Math.cos(slope);
  const up = TENNIS_RESTITUTION * flight.landingSpeed * Math.sin(slope);
  const bounce = simulateBallFlight(TENNIS_BALL, { speed: Math.hypot(across, up), angleDegrees: (Math.atan2(up, across) * 180) / Math.PI, height: 0 }, air);
  const whole = [...path, ...bounce.points.slice(1).map((p) => ({ x: landing + p.x, y: p.y }))];
  const [from, to] = stroke.land;
  const result = (ok: boolean, message: string): Shot => ({ path: whole, landed: path.length - 1, ok, message });
  if (landing < from) return result(false, `Short: it landed at ${landing.toFixed(1)} m.`);
  if (landing > to) return result(false, `Long: it landed at ${landing.toFixed(1)} m.`);
  if (stroke.kick !== undefined) {
    const high = heightAt(whole.slice(path.length - 1), BASELINE);
    if (high === null || high < stroke.kick) return result(false, `In, but the bounce was ${high === null ? "gone" : `${high.toFixed(1)} m up`} at the baseline: hit harder or higher.`);
  }
  return result(true, `In! It landed at ${landing.toFixed(1)} m after ${flight.flightTime.toFixed(2)} s.`);
}

export const KNOBS: Knobs<"speed" | "angle"> = {
  speed: { minimum: 8, maximum: 60, step: 0.2, drag: { x: 0.08 }, keys: [["softer", "harder", 0.2]] },
  angle: { minimum: -12, maximum: 55, step: 0.25, drag: { y: 0.08 }, keys: [["flatter", "steeper", 0.25]] },
};

// ---------- the stage: 35 px per metre ----------

export const PX_PER_M = 35;
export const COURT_Y = 440;
export const stageX = (metres: number) => 62 + metres * PX_PER_M;
export const stageY = (metres: number) => COURT_Y - metres * PX_PER_M;
const SAMPLE = 0.02;
const PAUSE = 0.6;

export interface TennisState {
  readonly tune: Tuning<"speed" | "angle">;
  readonly stroke: number;
  readonly balls: number;
  readonly shot: Shot | null;
  readonly time: number;
  readonly message: string;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  readonly lab: CaseState | null;
}

export function createTennis(level: number): TennisState {
  const found = caseOf(level);
  return { tune: createTuning({ speed: 20, angle: 4 }), stroke: 0, balls: ballsFor(level), shot: null, time: 0, message: found?.goal ?? pointOf(level).goal, events: [], lab: found && createCase(found) };
}

export const strokeNow = (state: TennisState, level: number): Stroke => {
  const { strokes } = pointOf(level);
  return strokes[Math.min(state.stroke, strokes.length - 1)]!;
};

/** What the racket will do now: the level's fixed values, else yours. */
export function swing(state: TennisState, level: number): { readonly speed: number; readonly angle: number } {
  const stroke = strokeNow(state, level);
  return { speed: stroke.speed ?? state.tune.values.speed, angle: stroke.angle ?? state.tune.values.angle };
}

/** Where the ball is along its path at a time since it was hit. */
export function ballAt(shot: Shot, time: number): Spot {
  const i = Math.min(shot.path.length - 1, Math.floor(time / SAMPLE));
  const a = shot.path[i]!;
  const b = shot.path[Math.min(shot.path.length - 1, i + 1)]!;
  const part = Math.min(1, time / SAMPLE - i);
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
}

export function stepTennis(state: TennisState, input: ArcadeInput, dt: number, level: number): TennisState {
  const found = caseOf(level);
  if (found) {
    const { next, tested } = stepCase(found, state.lab!, input, dt, "hit");
    return { ...state, lab: next, events: tested ? addSound(state.events, next.judged!.ok ? "win" : "bounce") : state.events };
  }
  const { strokes } = pointOf(level);
  if (state.stroke >= strokes.length) return state;
  const button = input.pressed.has(POINTER_DOWN) && input.pointer && input.pointer.y > 478;
  const tune = stepTuning(KNOBS, state.tune, button ? { ...input, pointer: null } : input, dt);
  const shot = state.shot;
  if (!shot) {
    if (!input.pressed.has("hit") || state.balls <= 0) return { ...state, tune };
    const { speed, angle } = swing({ ...state, tune }, level);
    return { ...state, tune, shot: playStroke(strokeNow(state, level), speed, angle), time: 0, balls: state.balls - 1, events: addSound(state.events, "whoosh") };
  }
  const time = state.time + dt;
  const lands = shot.landed * SAMPLE;
  const events = state.time < lands && time >= lands ? addSound(state.events, shot.ok ? "catch" : "bounce") : state.events;
  if (time < shot.path.length * SAMPLE + PAUSE) return { ...state, tune, time, events };
  const stroke = state.stroke + (shot.ok ? 1 : 0);
  return { ...state, tune, shot: null, time: 0, stroke, message: shot.message, events: stroke >= strokes.length ? addSound(events, "win") : events };
}

export function tennisVerdict(state: TennisState, level: number): { readonly status: "playing" | "won" | "lost"; readonly message: string } {
  const found = caseOf(level);
  if (found) return caseVerdict(found, state.lab!);
  const { strokes } = pointOf(level);
  if (state.stroke >= strokes.length) return { status: "won", message: strokes.length > 1 ? `Point won, all ${strokes.length} shots in!` : state.message };
  if (!state.shot && state.balls < strokes.length - state.stroke) return { status: "lost", message: `Out of balls. ${state.message}` };
  return { status: "playing", message: state.shot ? "…" : state.message };
}

export const tennisPhysics: ArcadeRules<TennisState> = {
  id: "tennis-physics",
  title: "Tennis Physics",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag left or right for how hard you hit and up or down for how steeply (keys: Left and Right, Up and Down), then Hit (Space). In the last two levels, set your answer and test it.",
  levels: [...POINTS.map(({ id, title, goal }) => ({ id, title, goal })), ...TENNIS_CASES.map(({ id, title, goal }) => ({ id, title, goal }))],
  actions: [
    { id: "softer", label: "Softer", keys: ["ArrowLeft", "a", "A"], hold: true },
    { id: "harder", label: "Harder", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "flatter", label: "Flatter", keys: ["ArrowDown", "s", "S"], hold: true },
    { id: "steeper", label: "Steeper", keys: ["ArrowUp", "w", "W"], hold: true },
    { id: "hit", label: "Hit!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createTennis,
  step: stepTennis,
  verdict: tennisVerdict,
  stars: (state, level) => {
    if (state.lab) return caseStars(state.lab);
    const wasted = ballsFor(level) - state.balls - pointOf(level).strokes.length;
    return wasted <= 0 ? 3 : wasted <= 2 ? 2 : 1;
  },
  hud: (state, level) => (state.lab ? { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES } : { lives: state.balls, maxLives: ballsFor(level), goal: { done: state.stroke, total: pointOf(level).strokes.length, label: "Shots" } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Set to: ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    const stroke = strokeNow(state, level);
    const { speed, angle } = swing(state, level);
    return `Hitting from ${stroke.height} metres up, ${stroke.at} metres from your baseline, at ${speed.toFixed(1)} metres per second and ${angle} degrees. Land between ${stroke.land[0]} and ${stroke.land[1]} metres. ${state.balls} balls left. ${state.message}`;
  },
  science: {
    idea: "A tennis ball is light and fast, so the air matters: drag pushes against its motion and grows with the square of the speed, bending the path down and cutting the distance. When it bounces it keeps only part of its vertical speed.",
    formula: "Drag F = ½ρ C A v².  Bounce: v up after = e × v down before, e ≈ 0.75.",
    explain: (state, level) => {
      const found = caseOf(level);
      if (found) return found.explain(state.lab!.judged?.value ?? state.lab!.tune.values.value);
      const stroke = strokeNow(state, level);
      const { speed, angle } = swing(state, level);
      const shot = playStroke(stroke, speed, angle);
      const vacuum = playStroke({ ...stroke, air: false }, speed, angle);
      return [
        { label: "This swing", value: `${speed.toFixed(1)} m/s at ${angle}°` },
        { label: stroke.air === false ? "Lands (no air)" : "Lands (with air)", value: `${shot.path[shot.landed]!.x.toFixed(1)} m` },
        { label: "The same swing without air", value: `${vacuum.path[vacuum.landed]!.x.toFixed(1)} m` },
      ];
    },
    assumptions: "A 57 g ball 6.7 cm across with a constant drag coefficient of 0.55 in still air; spin, and with it topspin dip and kick, is left out. At the bounce the ball keeps its sideways speed and 0.745 of its vertical speed. The net is 0.914 m high, 11.89 m from your baseline, and the court is 23.77 m long.",
  },
};
