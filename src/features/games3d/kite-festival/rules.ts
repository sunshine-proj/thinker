import { stageDrag, type StageGrip } from "../../../game-engine/play3d/stageDrag";
import { createRandom, emitParticles, stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import { type ArcadeRules, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { DIAMOND_KITE, calculateKiteCoefficients, calculateKiteEquilibrium, calculateKiteForces, calculateStallAngle, stepKite, type KiteState } from "../../../physics/fluids";

/**
 * Kite Festival (ROADMAP tasks 204, 310). Fly a kite through gusts and lulls to collect ribbons. You change only the
 * kite's tilt on its line (the bridle). More tilt meets the wind at a bigger angle (angle of attack), so the kite
 * gets more lift and climbs, and as it climbs the angle shrinks again, so it settles higher. Tilt it too far and the
 * flow breaks away from the back of the kite (the stall): the lift drops, the drag jumps and the kite sinks. Strong
 * gusts pull hard on the line, so flatten the kite before the line snaps. The kite moves on its line
 * (src/physics/fluids/kite.ts) and settles where tan φ = (L − m g) / D.
 */

const KITE = DIAMOND_KITE;
const DEG = Math.PI / 180;
export const FLYER = Object.freeze({ x: 110, y: 470 });
const LINE_PX = 360;
export const TILT_MIN = 10;
export const TILT_MAX = 100;
/** The line breaks above this pull, N. */
export const LINE_STRENGTH = 30;
/** Below this elevation the kite hits the bushes. */
export const CRASH_ELEVATION = 6 * DEG;
const RIBBON_REACH = 2.5 * DEG;
const SUBSTEPS = 4;
const START_ABOVE = 15 * DEG;

export interface KiteDay {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** Wind keyframes [time s, speed m/s], straight lines between them. */
  readonly wind: readonly (readonly [number, number])[];
  /** Ribbon elevations in degrees, collected in order. */
  readonly ribbons: readonly number[];
  readonly seconds: number;
  /** Bridle tilt at the start, degrees. */
  readonly startTilt: number;
}

export const KITE_DAYS: readonly KiteDay[] = Object.freeze([
  { id: "first-flight", title: "First flight", goal: "A steady breeze. Tilt the kite more to climb, less to sink, and catch each ribbon!", wind: [[0, 6]], ribbons: [45, 62], seconds: 50, startTilt: 30 },
  { id: "up-and-down", title: "Up and down", goal: "High, low, then high again.", wind: [[0, 6]], ribbons: [64, 25, 58], seconds: 60, startTilt: 50 },
  { id: "gentle-breeze", title: "Gentle breeze", goal: "Only a light wind today. Climb as high as you can, but don't stall!", wind: [[0, 3.5]], ribbons: [44, 25], seconds: 60, startTilt: 30 },
  { id: "the-lull", title: "The lull", goal: "The wind will drop for a while. Keep the kite flying!", wind: [[0, 6], [10, 6], [13, 3.2], [25, 3.2], [28, 6]], ribbons: [60, 25, 62], seconds: 60, startTilt: 40 },
  { id: "gusty-day", title: "Gusty day", goal: "Strong gusts! Use them to climb, but don't let the line snap.", wind: [[0, 5], [8, 5], [10, 11], [18, 11], [20, 5], [30, 5], [32, 11]], ribbons: [55, 68, 40, 66], seconds: 60, startTilt: 40 },
  { id: "storm-front", title: "Storm front", goal: "Very windy! Catch the ribbons without snapping the line.", wind: [[0, 9], [6, 12]], ribbons: [50, 70, 35], seconds: 50, startTilt: 70 },
  { id: "changing-sky", title: "Changing sky", goal: "Calm, then gusty, then calm again. Keep an eye on the windsock!", wind: [[0, 4], [12, 4], [15, 9], [27, 9], [30, 4]], ribbons: [42, 62, 70, 30, 50], seconds: 70, startTilt: 35 },
  { id: "festival-finale", title: "Festival finale", goal: "The big show! Six ribbons through a lull and a storm.", wind: [[0, 6], [8, 6], [11, 3.5], [20, 3.5], [23, 11], [33, 11], [36, 6]], ribbons: [50, 66, 30, 52, 70, 28], seconds: 80, startTilt: 35 },
  { id: "evening-calm", title: "Evening calm", goal: "The wind is dying down. Reach the high ribbons while there is still air to fly on.", wind: [[0, 7], [20, 7], [45, 4]], ribbons: [66, 50, 40], seconds: 60, startTilt: 45 },
  { id: "double-gust", title: "Double gust", goal: "Two sharp gusts. Flatten for each one, then climb again.", wind: [[0, 5], [10, 5], [12, 11.5], [17, 11.5], [19, 5], [30, 5], [32, 11.5], [37, 11.5], [39, 5]], ribbons: [60, 35, 66, 45], seconds: 70, startTilt: 40 },
]);

export const kiteDayOf = (level: number): KiteDay => KITE_DAYS[Math.min(KITE_DAYS.length - 1, Math.max(0, level))] as KiteDay;

/** Wind speed (m/s) at time t. */
export function windAt(day: KiteDay, t: number): number {
  const keys = day.wind;
  if (t <= (keys[0] as readonly [number, number])[0]) return (keys[0] as readonly [number, number])[1];
  for (let i = 1; i < keys.length; i += 1) {
    const [t1, w1] = keys[i] as readonly [number, number];
    const [t0, w0] = keys[i - 1] as readonly [number, number];
    if (t <= t1) return w0 + ((w1 - w0) * (t - t0)) / (t1 - t0);
  }
  return (keys[keys.length - 1] as readonly [number, number])[1];
}

export interface KiteGameState {
  readonly kite: KiteState;
  /** Bridle tilt (angle between line and kite), whole degrees. */
  readonly tilt: number;
  /** Angle of attack now, rad. */
  readonly alpha: number;
  readonly grip: StageGrip<number> | null;
  readonly time: number;
  readonly ribbon: number;
  readonly stalls: number;
  readonly stalled: boolean;
  readonly tension: number;
  readonly maxTension: number;
  readonly ended: "crash" | "snap" | "time" | null;
  readonly fx: readonly Particle[];
  readonly emissions: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createKiteDay(level: number): KiteGameState {
  const day = kiteDayOf(level);
  // A helper lets go of the kite a little above where it will settle.
  const kite = { elevation: Math.min(80 * DEG, (calculateKiteEquilibrium(KITE, day.startTilt * DEG, windAt(day, 0)) ?? 20 * DEG) + START_ABOVE), rate: 0 };
  const forces = calculateKiteForces(KITE, kite, day.startTilt * DEG, windAt(day, 0));
  return { kite, tilt: day.startTilt, alpha: forces.angleOfAttack, grip: null, time: 0, ribbon: 0, stalls: 0, stalled: forces.stalled, tension: forces.tension, maxTension: forces.tension, ended: null, fx: [], emissions: 0, events: [] };
}

function addEvent(events: KiteGameState["events"], effect: SoundEffect): KiteGameState["events"] {
  const id = (events[events.length - 1]?.id ?? 0) + 1;
  return [...events, { id, effect }].slice(-8);
}

export const kiteSpot = (elevation: number) => ({ x: FLYER.x + LINE_PX * Math.cos(elevation), y: FLYER.y - LINE_PX * Math.sin(elevation) });
/** Degrees of tilt per stage pixel dragged up or down. */
export const TILT_PER_PIXEL = 0.25;
const clampTilt = (tilt: number) => Math.min(TILT_MAX, Math.max(TILT_MIN, Math.round(tilt)));

export function stepKiteDay(state: KiteGameState, input: ArcadeInput, dt: number, level: number): KiteGameState {
  const day = kiteDayOf(level);
  if (state.ended || state.ribbon >= day.ribbons.length) return state;
  let { tilt, ribbon, stalls, events, fx, emissions, maxTension } = state;
  if (input.pressed.has("more-angle")) tilt = Math.min(TILT_MAX, tilt + 1);
  if (input.pressed.has("less-angle")) tilt = Math.max(TILT_MIN, tilt - 1);
  const drag = stageDrag(state.grip, tilt, input);
  if (drag.axis === "y") tilt = clampTilt(drag.from + drag.pixels * TILT_PER_PIXEL);
  if (tilt !== state.tilt) events = addEvent(events, "tap");

  let kite = state.kite;
  let forces = calculateKiteForces(KITE, kite, tilt * DEG, windAt(day, state.time));
  const h = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i += 1) {
    const t = state.time + h * i;
    kite = stepKite(KITE, kite, tilt * DEG, windAt(day, t), h);
    forces = calculateKiteForces(KITE, kite, tilt * DEG, windAt(day, t + h));
    maxTension = Math.max(maxTension, forces.tension);
  }
  const time = state.time + dt;
  const tension = forces.tension;
  const alpha = forces.angleOfAttack;
  const stalled = forces.stalled;
  if (stalled && !state.stalled) {
    stalls += 1;
    events = addEvent(events, "lose");
  }
  const target = day.ribbons[ribbon];
  if (target !== undefined && Math.abs(kite.elevation - target * DEG) <= RIBBON_REACH) {
    ribbon += 1;
    emissions += 1;
    const spot = kiteSpot(kite.elevation);
    fx = emitParticles(fx, { x: spot.x, y: spot.y, count: 18, speed: 180, spread: Math.PI * 2, life: 1, size: 7, colours: ["#ff6b5a", "#ffd23f", "#7b5cff", "#3ed6a5"], shape: "star" }, createRandom(emissions * 7919 + level));
    events = addEvent(events, ribbon >= day.ribbons.length ? "win" : "catch");
  }
  let ended: KiteGameState["ended"] = null;
  if (kite.elevation <= CRASH_ELEVATION) ended = "crash";
  else if (tension > LINE_STRENGTH) ended = "snap";
  else if (time >= day.seconds && ribbon < day.ribbons.length) ended = "time";
  if (ended && ended !== "time") events = addEvent(events, ended === "crash" ? "bounce" : "pop");
  return { kite, tilt, alpha, grip: drag.grip, time, ribbon, stalls, stalled, tension, maxTension, ended, fx: stepParticles(fx, dt, 120, 0.8), emissions, events };
}

function verdict(state: KiteGameState, level: number) {
  const day = kiteDayOf(level);
  if (state.ribbon >= day.ribbons.length) return { status: "won" as const, message: `All ${day.ribbons.length} ribbons! ${state.stalls === 0 ? "And not a single stall." : ""}`.trim() };
  if (state.ended === "crash") return { status: "lost" as const, message: state.stalled ? "Crash! The kite stalled: too steep, so the air stopped flowing smoothly over it and the lift dropped." : "Crash! Not enough lift to hold the kite up: it met the wind too flat. Tilt it more, but keep the angle gauge out of the red." };
  if (state.ended === "snap") return { status: "lost" as const, message: `Snap! The line pulled ${state.tension.toFixed(0)} N. Change the tilt slowly, and flatten the kite in strong wind to pull less.` };
  if (state.ended === "time") return { status: "lost" as const, message: `The festival is over: ${state.ribbon} of ${day.ribbons.length} ribbons.` };
  if (state.stalled) return { status: "playing" as const, message: "Stall! The kite meets the wind too steeply. Flatten it!" };
  if (state.tension > LINE_STRENGTH * 0.8) return { status: "playing" as const, message: "The line is straining! Flatten the kite." };
  return { status: "playing" as const, message: "Fly up or down to the next ribbon." };
}

/** Elevation the kite would settle at with this angle and wind (or null if it comes down). */
export const settleElevation = (tilt: number, wind: number) => calculateKiteEquilibrium(KITE, tilt * DEG, wind);

export const kiteFestival: ArcadeRules<KiteGameState> = {
  id: "kite-festival",
  title: "Kite Festival",
  worldId: "fluids",
  host: "bubbles",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag up anywhere to tilt the kite more into the wind (it climbs) or down to flatten it (it sinks). Keep the angle gauge out of the red stall zone, and flatten the kite in strong gusts. Keys: Up and Down change the tilt.",
  levels: KITE_DAYS.map((day) => ({ id: day.id, title: day.title, goal: day.goal })),
  actions: [
    { id: "more-angle", label: "Steeper", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "less-angle", label: "Flatter", keys: ["ArrowDown", "s", "S"], touchButton: true },
  ],
  guess: {
    prompt: "Where will the kite settle with its starting angle? Tap that spot on its dotted circle.",
    start: kiteSpot(45 * DEG),
    goodWithin: 45,
    answer: (_state, level) => {
      const day = kiteDayOf(level);
      return kiteSpot(settleElevation(day.startTilt, windAt(day, 0)) ?? 0);
    },
  },
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createKiteDay,
  step: stepKiteDay,
  verdict,
  stars: (state, _level, goodGuess) => Math.min(3, 1 + (state.stalls === 0 ? 1 : 0) + (goodGuess ? 1 : 0)) as 1 | 2 | 3,
  hud: (state, level) => {
    const day = kiteDayOf(level);
    return {
      goal: { done: state.ribbon, total: day.ribbons.length, label: "Ribbons" },
      meter: { label: "Line pull", value: Math.min(1, state.tension / LINE_STRENGTH), text: `${state.tension.toFixed(0)} of ${LINE_STRENGTH} N` },
    };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const day = kiteDayOf(level);
    const next = day.ribbons[state.ribbon];
    return `Wind ${windAt(day, state.time).toFixed(1)} metres per second. Kite tilt ${state.tilt} degrees, meeting the wind at ${Math.round(state.alpha / DEG)} degrees${state.stalled ? ", stalled" : ""}. The kite flies ${Math.round(state.kite.elevation / DEG)} degrees up${next !== undefined ? `; the next ribbon is at ${next} degrees` : ""}. Line pull ${state.tension.toFixed(0)} newtons. ${Math.max(0, Math.ceil(day.seconds - state.time))} seconds left.`;
  },
  science: {
    idea: "A kite tipped up into the wind turns the air downwards, and the air pushes the kite up and back: lift and drag. More angle means more lift, until the air can't follow the kite's back any more and breaks away: the stall. Lift is not about air 'having to meet up' at the back of the kite; it comes from turning the airflow.",
    formula: "Lift L = ½ ρ v² S C_L,  drag D = ½ ρ v² S C_D.  C_L ≈ a α up to the stall.  The kite settles where tan φ = (L − m g) / D.",
    explain: (state, level) => {
      const day = kiteDayOf(level);
      const wind = windAt(day, state.time);
      const coefficients = calculateKiteCoefficients(KITE, state.alpha);
      const settle = settleElevation(state.tilt, wind);
      return [
        { label: "Kite", value: `${KITE.mass * 1000} g, ${KITE.area} m², on ${KITE.lineLength} m of line` },
        { label: "Tilt and wind now", value: `tilt ${state.tilt}° in ${wind.toFixed(1)} m/s` },
        { label: "Angle of attack", value: `${(state.alpha / DEG).toFixed(1)}° (tilt − elevation, plus the effect of the kite's own motion)` },
        { label: "Lift and drag numbers", value: `C_L ${coefficients.lift.toFixed(2)}, C_D ${coefficients.drag.toFixed(2)}${coefficients.stalled ? " (stalled)" : ""}` },
        { label: "Stall angle", value: `${(calculateStallAngle(KITE) / DEG).toFixed(1)}°` },
        { label: "Where it would settle", value: settle === null ? "it can't stay up: lift is less than its weight" : `${(settle / DEG).toFixed(0)}° up` },
        { label: "Biggest line pull", value: `${state.maxTension.toFixed(1)} N (snaps at ${LINE_STRENGTH} N)` },
      ];
    },
    assumptions: "A side view: the kite moves only up and down its circle. The bridle holds the kite at a set tilt to its line, so its angle to the wind is the tilt minus the line's elevation (plus a little from its own motion). Lift rises in a straight line with angle up to a sharp stall at about 24°; after it, lift drops to just over half and drag jumps like a flat plate's. The wind is the same at every height and gusts ramp up over a couple of seconds. The line is straight, never sags and weighs nothing.",
  },
};
