import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { LUNAR_GRAVITY, STANDARD_GRAVITY } from "../../../physics/core";
import { calculateBottomGForce, calculateSpeedSquared, calculateTopGForce } from "../../../physics/mechanics";
import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState, type TuneCase } from "../../../game-engine/play3d/tuneCase";
import { RIDE_CASES } from "./cases";

/**
 * Roller Coaster Engineer (ROADMAP task 280): drag the first hill and the loop into shape, then let the car go. Its
 * speed comes from energy (height turned into speed, less rolling friction), and the seat force on the loop follows
 * from the speed there. The first three coasters are those of the round game this replaces. The last three levels are
 * the rides of Amusement Park Physics, which this game now includes (./cases.ts).
 *
 * Heights and radii in metres; the stage shows 8 px per metre.
 */
export interface Coaster {
  readonly title: string;
  readonly goal: string;
  readonly height: number;
  readonly radius: number;
  /** What the player shapes; the other is built already. */
  readonly adjust: "height" | "radius" | "both";
  readonly friction: number;
  /** Track length over which rolling friction acts on the way down, m. */
  readonly frictionPath: number;
  readonly minimumTopG: number;
  readonly maximumBottomG: number;
  readonly gravity: number;
}

const base = { friction: 0, frictionPath: 0, minimumTopG: 0, maximumBottomG: 6.5, gravity: STANDARD_GRAVITY };

export const COASTERS: readonly Coaster[] = Object.freeze([
  { ...base, title: "A first loop", goal: "Drag the hill to a height that gets the car round the loop without pressing riders harder than 6.5 g.", height: 18, radius: 10, adjust: "height" },
  { ...base, title: "Friction takes its toll", goal: "The same loop, but rolling friction acts over 150 m of track. How much higher must the hill be?", height: 20, radius: 10, adjust: "height", friction: 0.02, frictionPath: 150 },
  { ...base, title: "Hill and loop", goal: "Shape both. Riders must still feel at least 0.3 g in their seats at the top, and at most 6.5 g at the bottom.", height: 20, radius: 8, adjust: "both", friction: 0.02, frictionPath: 150, minimumTopG: 0.3 },
  { ...base, title: "Kiddie loop", goal: "A small 6 m loop. Does it need a small hill too?", height: 24, radius: 6, adjust: "height" },
  { ...base, title: "Giant loop", goal: "A 14 m loop needs plenty of speed.", height: 20, radius: 14, adjust: "height" },
  { ...base, title: "Fit the loop", goal: "The 24 m hill is already built. Drag the loop to a size the car can manage comfortably.", height: 24, radius: 13, adjust: "radius" },
  { ...base, title: "Rusty rails", goal: "Rough old rails: friction 0.05 over 200 m eats a lot of height.", height: 22, radius: 8, adjust: "height", friction: 0.05, frictionPath: 200 },
  { ...base, title: "Squeeze it in", goal: "A 35 m hill with friction. Which loop gives riders 0.2 g or more at the top?", height: 35, radius: 8, adjust: "radius", friction: 0.03, frictionPath: 200, minimumTopG: 0.2 },
  { ...base, title: "Moon park", goal: "A coaster on the Moon, where gravity is six times weaker. Does the hill need to be any different?", height: 18, radius: 10, adjust: "height", gravity: LUNAR_GRAVITY },
  { ...base, title: "Grand coaster", goal: "Your own ride: at least 0.35 g at the top, at most 6.5 g at the bottom, on friction rails.", height: 25, radius: 12, adjust: "both", friction: 0.04, frictionPath: 150, minimumTopG: 0.35 },
]);

export const coasterOf = (level: number): Coaster => COASTERS[Math.min(COASTERS.length - 1, Math.max(0, level))] as Coaster;

export const caseOf = (level: number): TuneCase | null => RIDE_CASES[level - COASTERS.length] ?? null;

export interface RideCheck {
  readonly bottomSpeed: number;
  readonly bottomG: number;
  /** Seat force at the top of the loop in g, or null when the car never gets there on the track. */
  readonly topG: number | null;
  readonly passed: boolean;
  readonly problem: string | null;
}

export function checkRide(coaster: Coaster, height: number, radius: number): RideCheck {
  const { gravity: g } = coaster;
  const squared = calculateSpeedSquared(0, height, 0, coaster.friction, coaster.frictionPath, g);
  if (squared <= 0) return { bottomSpeed: 0, bottomG: 1, topG: null, passed: false, problem: "Friction used up all the energy before the loop. Build a taller hill." };
  const bottomSpeed = Math.sqrt(squared);
  const bottomG = calculateBottomGForce(bottomSpeed, radius, g);
  const topSquared = squared - 4 * g * radius;
  const topG = topSquared > 0 && calculateTopGForce(Math.sqrt(topSquared), radius, g) >= 0 ? calculateTopGForce(Math.sqrt(topSquared), radius, g) : null;
  const problem =
    topG === null
      ? "Too slow at the top: the car left the track. A taller hill or a smaller loop."
      : topG < coaster.minimumTopG
        ? `Only ${topG.toFixed(2)} g held riders in at the top; this ride needs ${coaster.minimumTopG} g.`
        : bottomG > coaster.maximumBottomG
          ? `Riders felt ${bottomG.toFixed(1)} g at the bottom, above the ${coaster.maximumBottomG} g limit. Less hill or a wider loop.`
          : null;
  return { bottomSpeed, bottomG, topG, passed: problem === null, problem };
}

// ---------- the track ----------

export const PX_PER_M = 8;
export const FLOOR_Y = 470;
export const HILL_X = 70;
export const HILL_END_X = 310;
export const LOOP_X = 500;
export const END_X = 930;
export const MIN_HEIGHT = 8;
export const MAX_HEIGHT = 45;
export const MIN_RADIUS = 5;
export const MAX_RADIUS = 18;
export const HEIGHT_STEP = 0.5;
export const RADIUS_STEP = 0.25;

const HILL_LENGTH = (HILL_END_X - HILL_X) / PX_PER_M;
const RUN_IN = (LOOP_X - HILL_END_X) / PX_PER_M;
const RUN_OUT = (END_X - LOOP_X) / PX_PER_M;

export interface Pose {
  /** Metres right of the hill top and above the ground. */
  readonly x: number;
  readonly y: number;
}

/** Where the track is, `s` metres along it. */
export function trackAt(height: number, radius: number, s: number): Pose & { readonly loop: number | null } {
  if (s < HILL_LENGTH) return { x: s, y: (height * (1 + Math.cos((Math.PI * s) / HILL_LENGTH))) / 2, loop: null };
  const beforeLoop = HILL_LENGTH + RUN_IN;
  if (s < beforeLoop) return { x: s, y: 0, loop: null };
  const round = 2 * Math.PI * radius;
  if (s < beforeLoop + round) {
    const angle = (s - beforeLoop) / radius;
    return { x: beforeLoop + radius * Math.sin(angle), y: radius * (1 - Math.cos(angle)), loop: angle };
  }
  return { x: beforeLoop + (s - beforeLoop - round), y: 0, loop: null };
}
export const trackLength = (radius: number) => HILL_LENGTH + RUN_IN + 2 * Math.PI * radius + RUN_OUT;
export const toStage = (pose: Pose) => ({ x: HILL_X + pose.x * PX_PER_M, y: FLOOR_Y - pose.y * PX_PER_M });

/** Speed² on the track, from energy: friction's loss is spread over the way down the hill. */
export function speedSquaredAt(coaster: Coaster, height: number, radius: number, s: number): number {
  const loss = coaster.friction * coaster.frictionPath * Math.min(1, s / HILL_LENGTH);
  return 2 * coaster.gravity * (height - trackAt(height, radius, s).y - loss);
}

export interface CoasterState {
  readonly level: number;
  readonly height: number;
  readonly radius: number;
  readonly dragging: "height" | "radius" | null;
  readonly phase: "building" | "riding" | "falling" | "done";
  readonly s: number;
  readonly fall: (Pose & { readonly vx: number; readonly vy: number }) | null;
  readonly speed: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  /** Set on the park-ride levels instead of the coaster. */
  readonly lab: CaseState | null;
}

export function createCoaster(level: number): CoasterState {
  const coaster = coasterOf(level);
  const found = caseOf(level);
  return { level, height: coaster.height, radius: coaster.radius, dragging: null, phase: "building", s: 0, fall: null, speed: 0, events: [], lab: found && createCase(found) };
}

function addEvent(events: CoasterState["events"], effect: SoundEffect): CoasterState["events"] {
  return [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8);
}

const snap = (value: number, step: number, low: number, high: number) => Math.min(high, Math.max(low, Math.round(value / step) * step));
export const canAdjust = (level: number, what: "height" | "radius") => coasterOf(level).adjust === "both" || coasterOf(level).adjust === what;

/** Slow starts are drawn rolling at least this fast so the car leaves the top, m/s. */
const CREEP = 2;

export function stepCoaster(state: CoasterState, input: ArcadeInput, dt: number, level: number): CoasterState {
  const found = caseOf(level);
  if (found) {
    const { next, tested } = stepCase(found, state.lab!, input, dt, "go");
    return { ...state, lab: next, events: tested ? addSound(state.events, next.judged!.ok ? "win" : "lose") : state.events };
  }
  const coaster = coasterOf(level);
  if (state.phase === "done") return state;
  if (state.phase === "falling") {
    const fall = state.fall!;
    const vy = fall.vy - coaster.gravity * dt;
    const next = { x: fall.x + fall.vx * dt, y: Math.max(0, fall.y + fall.vy * dt), vx: fall.vx, vy };
    return next.y <= 0 ? { ...state, fall: next, phase: "done", events: addEvent(state.events, "splash") } : { ...state, fall: next };
  }
  if (state.phase === "riding") {
    const here = speedSquaredAt(coaster, state.height, state.radius, state.s);
    // Friction may stop the car on the way down.
    if (here <= 0 && state.s > 1) return { ...state, phase: "done", speed: 0, events: addEvent(state.events, "lose") };
    const speed = Math.max(CREEP, Math.sqrt(Math.max(0, here)));
    const s = state.s + speed * dt;
    const pose = trackAt(state.height, state.radius, s);
    const squared = speedSquaredAt(coaster, state.height, state.radius, s);
    // On the upper half of the loop the track can only push inwards: when gravity alone is too strong, the car falls.
    if (pose.loop !== null && (squared <= 0 || squared / (coaster.gravity * state.radius) + Math.cos(pose.loop) < 0)) {
      const v = Math.sqrt(Math.max(0, squared));
      return { ...state, s, speed: v, phase: "falling", fall: { x: pose.x, y: pose.y, vx: v * Math.cos(pose.loop), vy: v * Math.sin(pose.loop) }, events: addEvent(state.events, "whoosh") };
    }
    if (s >= trackLength(state.radius)) return { ...state, s: trackLength(state.radius), speed, phase: "done", events: addEvent(state.events, checkRide(coaster, state.height, state.radius).passed ? "star" : "lose") };
    return { ...state, s, speed };
  }
  let { height, radius, dragging } = state;
  const pointer = input.pointer;
  if (canAdjust(level, "height")) {
    if (input.pressed.has("up")) height = snap(height + HEIGHT_STEP, HEIGHT_STEP, MIN_HEIGHT, MAX_HEIGHT);
    if (input.pressed.has("down")) height = snap(height - HEIGHT_STEP, HEIGHT_STEP, MIN_HEIGHT, MAX_HEIGHT);
  }
  if (canAdjust(level, "radius")) {
    if (input.pressed.has("wider")) radius = snap(radius + RADIUS_STEP, RADIUS_STEP, MIN_RADIUS, MAX_RADIUS);
    if (input.pressed.has("tighter")) radius = snap(radius - RADIUS_STEP, RADIUS_STEP, MIN_RADIUS, MAX_RADIUS);
  }
  if (input.pressed.has(POINTER_DOWN) && pointer) {
    if (pointer.x < HILL_END_X - 40 && canAdjust(level, "height")) dragging = "height";
    else if (Math.abs(pointer.x - LOOP_X) < radius * PX_PER_M + 40 && canAdjust(level, "radius")) dragging = "radius";
  }
  if (dragging && pointer) {
    const metres = (FLOOR_Y - pointer.y) / PX_PER_M;
    if (dragging === "height") height = snap(metres, HEIGHT_STEP, MIN_HEIGHT, MAX_HEIGHT);
    else radius = snap(metres / 2, RADIUS_STEP, MIN_RADIUS, MAX_RADIUS);
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = null;
  const next = { ...state, height, radius, dragging };
  if (!input.pressed.has("go")) return next;
  return { ...next, dragging: null, phase: "riding", s: 0, events: addEvent(state.events, "whoosh") };
}

export function coasterVerdict(state: CoasterState, level: number) {
  const found = caseOf(level);
  if (found) return caseVerdict(found, state.lab!);
  const coaster = coasterOf(level);
  if (state.phase === "building") return { status: "playing" as const, message: coaster.goal };
  if (state.phase !== "done") return { status: "playing" as const, message: state.phase === "falling" ? "It's falling!" : "Hold on tight!" };
  const ride = checkRide(coaster, state.height, state.radius);
  if (ride.passed) return { status: "won" as const, message: `Ride approved: ${ride.topG!.toFixed(2)} g at the top, ${ride.bottomG.toFixed(1)} g at the bottom.` };
  return { status: "lost" as const, message: ride.problem! };
}

export const rollerCoaster: ArcadeRules<CoasterState> = {
  id: "roller-coaster",
  title: "Roller Coaster Engineer",
  worldId: "mechanics",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag the top of the first hill up or down (keys: Up and Down), drag the loop bigger or smaller (Left and Right), then Release (Space). On the park rides, drag (or use the arrow keys) to set the ride, then Release to try it.",
  levels: [...COASTERS.map((coaster, index) => ({ id: `coaster-${index + 1}`, title: coaster.title, goal: coaster.goal })), ...RIDE_CASES.map(({ id, title, goal }) => ({ id, title, goal }))],
  actions: [
    { id: "down", label: "▼ Hill", keys: ["ArrowDown", "s", "S"], touchButton: true },
    { id: "up", label: "▲ Hill", keys: ["ArrowUp", "w", "W"], touchButton: true },
    { id: "tighter", label: "− Loop", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "wider", label: "+ Loop", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "go", label: "Release!", keys: [" ", "Enter"], touchButton: true },
  ],
  guess: {
    prompt: "Where will the car be slowest after it leaves the hill? Tap the spot on the track.",
    start: { x: END_X - 60, y: FLOOR_Y },
    goodWithin: 50,
    answer: (state) => toStage({ x: HILL_LENGTH + RUN_IN, y: 2 * state.radius }),
    applies: (level) => level < COASTERS.length,
  },
  timing: { fixedTimeStepSeconds: 1 / 240 },
  create: createCoaster,
  step: stepCoaster,
  verdict: coasterVerdict,
  stars: (state, level, goodGuess) => {
    if (state.lab) return caseStars(state.lab);
    const coaster = coasterOf(level);
    // The seat force at the top can lie between the minimum and 6 g below the bottom limit; the middle is best.
    const high = coaster.maximumBottomG - 6;
    const off = Math.abs((checkRide(coaster, state.height, state.radius).topG ?? 0) - (high + coaster.minimumTopG) / 2) / ((high - coaster.minimumTopG) / 2);
    return Math.min(3, (off <= 0.4 ? 3 : off <= 0.75 ? 2 : 1) + (goodGuess ? 1 : 0)) as 1 | 2 | 3;
  },
  hud: (state) => (state.lab ? { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES } : { meter: { label: "Speed", value: Math.min(1, state.speed / 30), text: `${state.speed.toFixed(1)} m/s` } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Set to: ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    const coaster = coasterOf(level);
    return `${coaster.title}. A ${state.height.toFixed(1)} metre hill and a loop of radius ${state.radius.toFixed(2)} metres. Friction ${coaster.friction} over ${coaster.frictionPath} metres. Riders need at least ${coaster.minimumTopG} g at the top and at most ${coaster.maximumBottomG} g at the bottom. ${state.phase === "building" ? "Not released yet." : `The car is moving at ${state.speed.toFixed(1)} metres per second.`}`;
  },
  science: {
    idea: "Height turns into speed on the way down, and speed back into height going up the loop. At the top the car must still be fast enough for the track to push down on it; at the bottom the seat must both carry the rider and bend their path, so they feel heavy.",
    formula: "v² = 2g(h − y − μs).  Seat force: bottom 1 + v²/(gR) g, top v²/(gR) − 1 g.",
    explain: (state, level) => {
      const found = caseOf(level);
      if (found) return found.explain(state.lab!.judged?.value ?? state.lab!.tune.values.value);
      const coaster = coasterOf(level);
      const ride = checkRide(coaster, state.height, state.radius);
      const items = [
        { label: "Hill and loop", value: `h = ${state.height.toFixed(1)} m, R = ${state.radius.toFixed(2)} m` },
        { label: "Gravity", value: `${coaster.gravity.toFixed(2)} m/s²` },
        { label: "Height lost to friction", value: `${(coaster.friction * coaster.frictionPath).toFixed(1)} m` },
      ];
      if (state.phase === "done") items.push({ label: "Speed at the bottom", value: `${ride.bottomSpeed.toFixed(1)} m/s` }, { label: "Seat force at the bottom", value: `${ride.bottomG.toFixed(1)} g` }, { label: "Seat force at the top", value: ride.topG === null ? "the car left the track" : `${ride.topG.toFixed(2)} g` });
      return items;
    },
    assumptions: "The car is a point on a track with a constant rolling friction coefficient acting over a stated length on the way down, and no friction in the loop or air drag. The loop is a circle joined to level track. With no harness, riders and car leave the track as soon as gravity alone exceeds the pull needed to follow it. The car starts with a push too small to count. On the park rides riders are points in steady circles, the drop tower brakes evenly after a fall without air, and the Rotor wall has a constant friction coefficient.",
  },
};
