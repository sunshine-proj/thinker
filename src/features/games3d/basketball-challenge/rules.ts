import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState, type TuneCase } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { advanceProjectile, launchProjectile, type ProjectileState } from "../../../physics/mechanics";
import { BOUNCE_CASES } from "./cases";

/**
 * Basketball Challenge (ROADMAP task 316): drag to set the release angle and speed, then shoot. The ball flies as a
 * projectile and bounces off the backboard. The first ten courts are those of the live version it replaces; the last
 * two are about how a ball bounces (./cases.ts).
 */
export const RELEASE_HEIGHT = 2;
export const RIM_HEIGHT = 3.05;
export const RIM_RADIUS = 0.23;
export const BALL_RADIUS = 0.12;
export const BOARD_OFFSET = 0.38;
export const BOARD_RESTITUTION = 0.6;
export const MAX_SHOTS = 6;

export interface Court {
  readonly title: string;
  readonly goal: string;
  readonly distance: number;
  readonly defender: { readonly x: number; readonly height: number } | null;
}

export const COURTS: readonly Court[] = Object.freeze<Court[]>([
  { title: "Free throw", goal: "Score from the free-throw line, 4.2 m from the hoop.", distance: 4.2, defender: null },
  { title: "Three-pointer", goal: "Score from 6.75 m.", distance: 6.75, defender: null },
  { title: "Over the defender", goal: "A 2.9 m-tall block stands 1 m in front of you. Loft the ball over it and score from 5 m.", distance: 5, defender: { x: 1, height: 2.9 } },
  { title: "Close range", goal: "Score from 2.5 m, right under the hoop.", distance: 2.5, defender: null },
  { title: "Mid-range", goal: "Score from 5.5 m.", distance: 5.5, defender: null },
  { title: "Deep three", goal: "A long shot from 8 m.", distance: 8, defender: null },
  { title: "Tall guard", goal: "A 3 m-tall defender 1.5 m in front of you. Score from 6 m.", distance: 6, defender: { x: 1.5, height: 3 } },
  { title: "Close block", goal: "The defender is right in front of you (0.7 m) and 2.7 m tall. Score from 4 m.", distance: 4, defender: { x: 0.7, height: 2.7 } },
  { title: "Half court", goal: "From 10 m, half the court away.", distance: 10, defender: null },
  { title: "Buzzer beater", goal: "From 7 m over a 3.1 m defender 2 m away.", distance: 7, defender: { x: 2, height: 3.1 } },
]);

export const courtOf = (level: number): Court => COURTS[Math.min(COURTS.length - 1, Math.max(0, level))] as Court;
export const caseOf = (level: number): TuneCase | null => BOUNCE_CASES[level - COURTS.length] ?? null;

// ---------- the stage: 70 px per metre, the shooter always in the same place ----------

export const PX_PER_M = 70;
export const FLOOR_Y = 460;
export const stageX = (metres: number) => 90 + metres * PX_PER_M;
export const stageY = (metres: number) => FLOOR_Y - metres * PX_PER_M;

export const KNOBS: Knobs<"angle" | "speed"> = {
  angle: { minimum: 20, maximum: 75, step: 0.5, drag: { y: 0.15 }, keys: [["flatter", "steeper", 0.5]] },
  speed: { minimum: 4, maximum: 12, step: 0.05, drag: { x: 0.012 }, keys: [["softer", "harder", 0.05]] },
};

export interface HoopState {
  readonly tune: Tuning<"angle" | "speed">;
  readonly ball: ProjectileState | null;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly shots: number;
  readonly scored: boolean;
  readonly last: string | null;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  /** Set on the bounce levels instead of the court. */
  readonly lab: CaseState | null;
}

export function createHoop(level: number): HoopState {
  const found = caseOf(level);
  return { tune: createTuning({ angle: 50, speed: 7 }), ball: null, trail: [], shots: 0, scored: false, last: null, events: [], lab: found && createCase(found) };
}

export function stepHoop(state: HoopState, input: ArcadeInput, dt: number, level: number): HoopState {
  const found = caseOf(level);
  if (found) {
    const { next, tested } = stepCase(found, state.lab!, input, dt, "shoot");
    return { ...state, lab: next, events: tested ? addSound(state.events, next.judged!.ok ? "win" : "bounce") : state.events };
  }
  if (state.scored) return state;
  const court = courtOf(level);
  const button = input.pressed.has(POINTER_DOWN) && input.pointer && input.pointer.y > 478;
  const tune = stepTuning(KNOBS, state.tune, button ? { ...input, pointer: null } : input, dt);
  if (!state.ball) {
    if (!input.pressed.has("shoot") || state.shots >= MAX_SHOTS) return { ...state, tune };
    const ball = launchProjectile(0, RELEASE_HEIGHT, tune.values.speed, tune.values.angle);
    return { ...state, tune, ball, trail: [{ x: 0, y: RELEASE_HEIGHT }], events: addSound(state.events, "whoosh") };
  }
  let events = state.events;
  let next = advanceProjectile(state.ball, dt);
  const board = court.distance + BOARD_OFFSET;
  if (next.x + BALL_RADIUS >= board && next.vx > 0 && next.y > RIM_HEIGHT - 0.1 && next.y < RIM_HEIGHT + 1.05) {
    next = { ...next, x: board - BALL_RADIUS, vx: -BOARD_RESTITUTION * next.vx };
    events = addSound(events, "bounce");
  }
  const trail = [...state.trail, { x: next.x, y: next.y }];
  const over = (scored: boolean, last: string): HoopState => ({ ...state, tune, ball: null, trail, shots: state.shots + 1, scored, last, events: addSound(events, scored ? "star" : "bounce") });
  if (state.ball.y > RIM_HEIGHT && next.y <= RIM_HEIGHT && next.vy < 0) {
    const fraction = (state.ball.y - RIM_HEIGHT) / (state.ball.y - next.y);
    const x = state.ball.x + fraction * (next.x - state.ball.x);
    if (Math.abs(x - court.distance) <= RIM_RADIUS - BALL_RADIUS) return over(true, "Swish!");
  }
  if (court.defender && Math.abs(next.x - court.defender.x) < 0.15 && next.y < court.defender.height) return over(false, "Blocked by the defender.");
  if (next.y <= BALL_RADIUS || next.x > board + 1 || next.x < -2) return over(false, next.x < court.distance ? "Short of the hoop." : "Long: past the hoop.");
  return { ...state, tune, ball: next, trail, events };
}

export function hoopVerdict(state: HoopState, level: number): { readonly status: "playing" | "won" | "lost"; readonly message: string } {
  const found = caseOf(level);
  if (found) return caseVerdict(found, state.lab!);
  if (state.scored) return { status: "won", message: `Scored with shot ${state.shots}.` };
  if (state.shots >= MAX_SHOTS && !state.ball) return { status: "lost", message: `Out of shots. ${state.last ?? ""}`.trim() };
  return { status: "playing", message: state.ball ? "Ball in the air…" : state.last ? `${state.last} ${MAX_SHOTS - state.shots} shots left.` : courtOf(level).goal };
}

export const basketballChallenge: ArcadeRules<HoopState> = {
  id: "basketball-challenge",
  title: "Basketball Challenge",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag up or down for the release angle and left or right for the speed (keys: Up and Down, Left and Right), then Shoot (Space). In the last two levels, set your answer and drop the ball.",
  levels: [...COURTS.map((court, index) => ({ id: `court-${index + 1}`, title: court.title, goal: court.goal })), ...BOUNCE_CASES.map((entry) => ({ id: entry.id, title: entry.title, goal: entry.goal }))],
  actions: [
    { id: "flatter", label: "Flatter", keys: ["ArrowDown", "s", "S"], hold: true },
    { id: "steeper", label: "Steeper", keys: ["ArrowUp", "w", "W"], hold: true },
    { id: "softer", label: "Softer", keys: ["ArrowLeft", "a", "A"], hold: true },
    { id: "harder", label: "Harder", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "shoot", label: "Shoot!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 240 },
  create: createHoop,
  step: stepHoop,
  verdict: hoopVerdict,
  stars: (state) => (state.lab ? caseStars(state.lab) : state.shots <= 1 ? 3 : state.shots <= 3 ? 2 : 1),
  hud: (state) => (state.lab ? { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES } : { lives: MAX_SHOTS - state.shots, maxLives: MAX_SHOTS }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Set to: ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    return `Hoop ${courtOf(level).distance} metres away. Release ${state.tune.values.speed.toFixed(2)} metres per second at ${state.tune.values.angle} degrees. ${state.last ?? ""} ${MAX_SHOTS - state.shots} shots left.`;
  },
  science: {
    idea: "After release the ball moves sideways at a steady speed while gravity changes its vertical speed by 9.81 m/s every second. A steeper shot comes down more vertically, so the hoop looks bigger to the ball. A bouncing ball keeps the same fraction of its height each time.",
    formula: "x = v cos θ · t,  y = 2 + v sin θ · t − ½ g t².  Bounce: rebound = e² × drop.",
    explain: (state, level) => {
      const found = caseOf(level);
      if (found) return found.explain(state.lab!.judged?.value ?? state.lab!.tune.values.value);
      return [
        { label: "Release", value: `${state.tune.values.speed.toFixed(2)} m/s at ${state.tune.values.angle}°` },
        { label: "Hoop", value: `${courtOf(level).distance} m away, ${RIM_HEIGHT} m high` },
        { label: "Last shot", value: state.last ?? "none yet" },
      ];
    },
    assumptions: "No air resistance or spin, release 2 m above the floor, a rim 3.05 m high and 46 cm across, the ball counted in when its centre drops through the rim with clearance for its radius, rim bounces ignored, and a backboard that keeps 0.6 of the sideways speed. The bounce levels use one coefficient of restitution at every bounce.",
  },
};
