import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { addSound } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { advanceProjectile, calculateBottomGForce, calculateSlopeAcceleration, calculateSpeedAtBottom, launchProjectile, type ProjectileState } from "../../../physics/mechanics";

/**
 * Skate Park (ROADMAP task 317): drag the drop-in ramp up or down and tilt the kicker, then send the skater. Speed at
 * the bottom comes from the height (less rolling friction), the jump is projectile motion, and in the loop the track
 * can only push, so too slow means falling off. The ten courses are those of the 2D game this replaces.
 */
export const RAMP_ANGLE = 35;
/** Rolling friction of skateboard wheels plus air, as an effective coefficient. */
export const ROLLING = 0.08;
export const RUN_UP = 2;
export const LOOP_RADIUS = 1.5;
export const MAX_LOOP_G = 7;

export interface Course {
  readonly title: string;
  readonly goal: string;
  readonly kind: "jump" | "spin" | "loop";
  readonly landFrom?: number;
  readonly landTo?: number;
  readonly airtime?: number;
}

export const COURSES: readonly Course[] = Object.freeze<Course[]>([
  { title: "First jump", goal: "Drop in, fly off the kicker and land on the deck between 3 m and 5 m away.", kind: "jump", landFrom: 3, landTo: 5 },
  { title: "Spin trick", goal: "Stay in the air for at least 1 second to spin, and land between 4 m and 7 m away.", kind: "spin", landFrom: 4, landTo: 7, airtime: 1 },
  { title: "Loop the loop", goal: "Make it all the way round the 1.5 m loop, without going so fast that it squashes you at more than 7 g.", kind: "loop" },
  { title: "Short hop", goal: "A little jump: land between 1.5 m and 2.5 m away.", kind: "jump", landFrom: 1.5, landTo: 2.5 },
  { title: "Long jump", goal: "Fly far! Land between 6 m and 8 m away.", kind: "jump", landFrom: 6, landTo: 8 },
  { title: "Precise landing", goal: "A narrow deck: land between 4 m and 4.5 m away.", kind: "jump", landFrom: 4, landTo: 4.5 },
  { title: "Big air", goal: "Stay up for at least 1.3 seconds, and land between 6 m and 10 m away.", kind: "spin", landFrom: 6, landTo: 10, airtime: 1.3 },
  { title: "Quick spin", goal: "A 1.2-second spin, landing between 5 m and 6 m away.", kind: "spin", landFrom: 5, landTo: 6, airtime: 1.2 },
  { title: "Huge spin", goal: "At least 1.6 seconds in the air, landing 8 m to 12 m away.", kind: "spin", landFrom: 8, landTo: 12, airtime: 1.6 },
  { title: "Loop champion", goal: "The loop once more, for the championship: all the way round, under 7 g.", kind: "loop" },
]);

export const courseOf = (level: number): Course => COURSES[Math.min(COURSES.length - 1, Math.max(0, level))] as Course;

// ---------- the stage: 40 px per metre, the lip of the kicker always in the same place ----------

export const PX_PER_M = 40;
export const GROUND_Y = 440;
export const LIP_X = 453;
export const stageX = (metres: number) => LIP_X + metres * PX_PER_M;
export const stageY = (metres: number) => GROUND_Y - metres * PX_PER_M;
export const rampLength = (height: number) => height / Math.sin((RAMP_ANGLE * Math.PI) / 180);
/** Where the top of the drop-in ramp is, m behind the lip. */
export const rampTop = (height: number) => -RUN_UP - height / Math.tan((RAMP_ANGLE * Math.PI) / 180);

/** Speed (m/s) at the bottom of the drop-in ramp, with rolling friction. */
export function dropInSpeed(height: number): number {
  return calculateSpeedAtBottom(rampLength(height), RAMP_ANGLE, ROLLING);
}

export const KNOBS: Knobs<"height" | "kicker"> = {
  height: { minimum: 0.5, maximum: 6, step: 0.05, drag: { y: 0.02 }, keys: [["lower", "higher", 0.05]] },
  kicker: { minimum: 15, maximum: 60, step: 1, drag: { x: 0.2 }, keys: [["flatter", "steeper", 1]] },
};

export interface SkateState {
  readonly level: number;
  readonly tune: Tuning<"height" | "kicker">;
  readonly phase: "ready" | "ramp" | "flat" | "air" | "loop" | "landed" | "crashed";
  /** Distance along the current section, m. */
  readonly distance: number;
  readonly speed: number;
  readonly flight: ProjectileState | null;
  readonly airtime: number;
  readonly loopAngle: number;
  readonly landingX: number | null;
  readonly message: string;
  readonly launchSpeed: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createSkate(level: number): SkateState {
  return { level, tune: createTuning({ height: 1.5, kicker: 30 }), phase: "ready", distance: 0, speed: 0, flight: null, airtime: 0, loopAngle: 0, landingX: null, message: courseOf(level).goal, launchSpeed: 0, events: [] };
}

export function stepSkate(state: SkateState, input: ArcadeInput, dt: number, level: number): SkateState {
  const course = courseOf(level);
  const { height, kicker } = state.tune.values;
  switch (state.phase) {
    case "ready": {
      if (input.pressed.has("go")) return { ...state, phase: "ramp", distance: 0, speed: 0, message: "Dropping in!", events: addSound(state.events, "whoosh") };
      // A press on a touch button is not a drag; the loop has no kicker to tilt.
      const tune = stepTuning(KNOBS, state.tune, input.pressed.has(POINTER_DOWN) && input.pointer && input.pointer.y > 478 ? { ...input, pointer: null } : input, dt);
      return { ...state, tune: course.kind === "loop" ? { ...tune, values: { ...tune.values, kicker: state.tune.values.kicker } } : tune };
    }
    case "ramp": {
      const a = calculateSlopeAcceleration(RAMP_ANGLE, ROLLING);
      const speed = state.speed + a * dt;
      const distance = state.distance + state.speed * dt + 0.5 * a * dt * dt;
      if (distance >= rampLength(height)) {
        const exact = dropInSpeed(height);
        return { ...state, phase: "flat", distance: 0, speed: exact, launchSpeed: exact, message: `${exact.toFixed(1)} m/s at the bottom!` };
      }
      return { ...state, speed, distance };
    }
    case "flat": {
      const distance = state.distance + state.speed * dt;
      if (distance < RUN_UP) return { ...state, distance };
      if (course.kind === "loop") return { ...state, phase: "loop", loopAngle: 0 };
      return { ...state, phase: "air", flight: launchProjectile(0, 0, state.speed, kicker), airtime: 0, events: addSound(state.events, "whoosh") };
    }
    case "air": {
      const previous = state.flight!;
      const flight = advanceProjectile(previous, dt);
      const airtime = state.airtime + dt;
      if (flight.y > 0) return { ...state, flight, airtime };
      const fraction = previous.y / (previous.y - flight.y);
      const landingX = previous.x + fraction * (flight.x - previous.x);
      const time = airtime - dt * (1 - fraction);
      const onDeck = landingX >= course.landFrom! && landingX <= course.landTo!;
      const longEnough = time >= (course.airtime ?? 0);
      return {
        ...state,
        flight: { ...flight, y: 0, x: landingX },
        airtime: time,
        landingX,
        phase: onDeck && longEnough ? "landed" : "crashed",
        message: !onDeck
          ? `Landed at ${landingX.toFixed(1)} m: ${landingX < course.landFrom! ? "short of the deck" : "past the deck"}!`
          : !longEnough
            ? `Only ${time.toFixed(2)} s in the air: not enough time to spin. Try a steeper kicker.`
            : `Landed at ${landingX.toFixed(1)} m after ${time.toFixed(2)} s in the air!`,
        events: addSound(state.events, onDeck && longEnough ? "star" : "bounce"),
      };
    }
    case "loop": {
      const v0 = state.launchSpeed;
      const bottom = calculateBottomGForce(v0, LOOP_RADIUS);
      if (bottom > MAX_LOOP_G) return { ...state, phase: "crashed", message: `Too fast! ${bottom.toFixed(1)} g at the bottom of the loop. Start lower.`, events: addSound(state.events, "bounce") };
      const g = STANDARD_GRAVITY;
      const squared = v0 * v0 - 2 * g * LOOP_RADIUS * (1 - Math.cos(state.loopAngle));
      // The track pushes with N = m (v²/r + g cos φ); when that reaches zero the skater falls off.
      if (squared <= 0 || squared / LOOP_RADIUS + g * Math.cos(state.loopAngle) <= 0) {
        return { ...state, phase: "crashed", message: `Fell off ${((state.loopAngle * 180) / Math.PI).toFixed(0)}° round the loop: not enough speed. Start higher.`, events: addSound(state.events, "bounce") };
      }
      const loopAngle = state.loopAngle + (Math.sqrt(squared) / LOOP_RADIUS) * dt;
      if (loopAngle >= 2 * Math.PI) return { ...state, loopAngle: 2 * Math.PI, phase: "landed", message: `All the way round! ${bottom.toFixed(1)} g at the bottom.`, events: addSound(state.events, "star") };
      return { ...state, loopAngle, speed: Math.sqrt(squared) };
    }
    default:
      return state;
  }
}

/** Where the skater is, m from the lip and above the ground. */
export function skaterAt(state: SkateState): { readonly x: number; readonly y: number } {
  const { height } = state.tune.values;
  if (state.phase === "ready") return { x: rampTop(height), y: height };
  if (state.phase === "ramp") {
    const along = state.distance / rampLength(height);
    return { x: rampTop(height) + along * (-RUN_UP - rampTop(height)), y: height * (1 - along) };
  }
  if (state.phase === "flat") return { x: state.distance - RUN_UP, y: 0 };
  if (courseOf(state.level).kind === "loop") return { x: LOOP_RADIUS * Math.sin(state.loopAngle), y: LOOP_RADIUS * (1 - Math.cos(state.loopAngle)) };
  return state.flight!;
}

function skateStars(state: SkateState, level: number): 1 | 2 | 3 {
  const course = courseOf(level);
  if (course.kind === "loop") {
    const g = calculateBottomGForce(state.launchSpeed, LOOP_RADIUS);
    return g <= 6.3 ? 3 : g <= 6.7 ? 2 : 1;
  }
  const middle = (course.landFrom! + course.landTo!) / 2;
  const off = Math.abs(state.landingX! - middle) / ((course.landTo! - course.landFrom!) / 2);
  return off <= 0.3 ? 3 : off <= 0.7 ? 2 : 1;
}

export const skatePark: ArcadeRules<SkateState> = {
  id: "skate-park",
  title: "Skate Park",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag up or down to raise the drop-in ramp and left or right to tilt the kicker (keys: Up and Down, Left and Right), then Drop in (Space).",
  levels: COURSES.map((course, index) => ({ id: `course-${index + 1}`, title: course.title, goal: course.goal })),
  actions: [
    { id: "lower", label: "Lower ramp", keys: ["ArrowDown", "s", "S"], hold: true },
    { id: "higher", label: "Higher ramp", keys: ["ArrowUp", "w", "W"], hold: true },
    { id: "flatter", label: "Flatter kicker", keys: ["ArrowLeft", "a", "A"], hold: true },
    { id: "steeper", label: "Steeper kicker", keys: ["ArrowRight", "d", "D"], hold: true },
    { id: "go", label: "Drop in!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Where will the skater land? Tap the spot on the ground.",
    start: { x: stageX(3), y: GROUND_Y },
    goodWithin: 36,
    answer: (state) => ({ x: stageX(state.landingX ?? 0), y: GROUND_Y }),
    applies: (level) => courseOf(level).kind !== "loop",
  },
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createSkate,
  step: stepSkate,
  verdict: (state) => ({ status: state.phase === "landed" ? "won" : state.phase === "crashed" ? "lost" : "playing", message: state.message }),
  stars: (state, level, goodGuess) => Math.min(3, skateStars(state, level) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state) => ({ meter: { label: "Speed", value: Math.min(1, state.speed / 11), text: `${state.speed.toFixed(1)} m/s` } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) =>
    `${courseOf(level).title}. Drop-in height ${state.tune.values.height.toFixed(2)} metres${courseOf(level).kind === "loop" ? "" : `, kicker angle ${state.tune.values.kicker} degrees`}. ${state.message}`,
  science: {
    idea: "Going down the ramp, height energy turns into speed: the higher you start, the faster you go, although friction steals a little. Off the kicker you fly like a ball: a faster take-off and an angle near 45° go farther, and a steeper angle keeps you in the air longer. In the loop you need enough speed at the top or you fall, but too much squashes you at the bottom.",
    formula: "v² = 2g h (1 − μ / tan 35°).  Jump: R = v² sin 2θ / g, t = 2v sin θ / g.  Loop: v² at the top ≥ g r.",
    explain: (state, level) => {
      const course = courseOf(level);
      const { height, kicker } = state.tune.values;
      const speed = dropInSpeed(height);
      const items = [{ label: "Speed at the bottom", value: `${speed.toFixed(1)} m/s from ${height.toFixed(2)} m` }];
      if (course.kind === "loop") {
        items.push({ label: "Speed needed at the top √(g r)", value: `${Math.sqrt(STANDARD_GRAVITY * LOOP_RADIUS).toFixed(1)} m/s` }, { label: "g-force at the bottom", value: `${calculateBottomGForce(speed, LOOP_RADIUS).toFixed(1)} g (max ${MAX_LOOP_G})` });
      } else {
        const angle = (kicker * Math.PI) / 180;
        items.push({ label: "Jump v² sin 2θ / g", value: `${((speed * speed * Math.sin(2 * angle)) / STANDARD_GRAVITY).toFixed(2)} m` }, { label: "Airtime 2v sin θ / g", value: `${((2 * speed * Math.sin(angle)) / STANDARD_GRAVITY).toFixed(2)} s` });
      }
      return items;
    },
    assumptions: "A straight 35° drop-in ramp with an effective rolling-friction coefficient of 0.08, a 2 m flat run-up with no losses, take-off and landing at the same height, no air resistance in flight, and a loop entered without losses. The skater is treated as a point.",
  },
};
