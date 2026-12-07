import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { STANDARD_GRAVITY } from "../../../physics/core";
import { SLED_ON_SNOW, calculateBicycleSpeed, calculateCriticalAngle, calculateDriveForce, calculateResistiveForce, calculateRunOutDistance, calculateSlopeAcceleration, calculateSpeedAtBottom, calculateWheelTorque } from "../../../physics/mechanics";

import { CASE_TRIES, addSound, caseStars, caseVerdict, createCase, stepCase, type CaseState, type TuneCase } from "../../../game-engine/play3d/tuneCase";
import { GEAR_CASES } from "./cases";

/**
 * Bike Downhill Race (ROADMAP task 280): pedal, brake and change gear down a mountain road, braking before each bend.
 * Two snow slopes took over Sled Slope: where a sled starts to slip, and how long a slope stops it in a finish zone.
 * The ten hills are those of the 2D game this replaces, in the same order.
 */

const MASS = 80;
const DRAG_AREA = 0.5;
const ROLLING = 0.008;
const WHEEL_CIRCUMFERENCE = 2.1;
const FRONT_TEETH = 44;
export const REAR_TEETH = [32, 21, 14] as const;
const CADENCE = 90;
const PEDAL_TORQUE = 40;
const PEDAL_POWER = 250;

interface Piece { readonly length: number; readonly gradePercent: number; readonly cornerRadius: number | null }
interface Hill { readonly title: string; readonly goal: string; readonly pieces: readonly Piece[]; readonly grip: number; readonly brakeGrip: number; readonly timeLimit: number }
export const HILLS: readonly Hill[] = [
  { title: "Downhill dash", goal: "Race down the hill, brake for the hairpin bend, and finish in under 60 s.", pieces: [{ length: 300, gradePercent: -10, cornerRadius: null }, { length: 30, gradePercent: 0, cornerRadius: 15 }, { length: 120, gradePercent: 0, cornerRadius: null }], grip: 0.7, brakeGrip: 0.6, timeLimit: 60 },
  { title: "Twisty and steep", goal: "Two tight bends, then a short climb to the finish: pick a low gear for it. Under 75 s.", pieces: [{ length: 250, gradePercent: -12, cornerRadius: null }, { length: 25, gradePercent: -4, cornerRadius: 12 }, { length: 200, gradePercent: -8, cornerRadius: null }, { length: 25, gradePercent: 0, cornerRadius: 9 }, { length: 120, gradePercent: 6, cornerRadius: null }], grip: 0.7, brakeGrip: 0.6, timeLimit: 75 },
  { title: "Rainy race", goal: "The road is wet: the tyres grip less, so you must take the bends slower and brake earlier. Under 70 s.", pieces: [{ length: 300, gradePercent: -10, cornerRadius: null }, { length: 30, gradePercent: -2, cornerRadius: 14 }, { length: 200, gradePercent: -6, cornerRadius: null }, { length: 30, gradePercent: 0, cornerRadius: 20 }, { length: 80, gradePercent: 0, cornerRadius: null }], grip: 0.4, brakeGrip: 0.35, timeLimit: 70 },
  { title: "Gentle slope", goal: "A long, gentle hill with one wide bend. Under 70 s.", pieces: [{ length: 400, gradePercent: -5, cornerRadius: null }, { length: 40, gradePercent: 0, cornerRadius: 30 }, { length: 150, gradePercent: 0, cornerRadius: null }], grip: 0.7, brakeGrip: 0.6, timeLimit: 70 },
  { title: "Hairpins", goal: "Three tight hairpins on a steep hill. Under 90 s.", pieces: [{ length: 150, gradePercent: -12, cornerRadius: null }, { length: 20, gradePercent: -4, cornerRadius: 10 }, { length: 150, gradePercent: -12, cornerRadius: null }, { length: 20, gradePercent: -4, cornerRadius: 10 }, { length: 150, gradePercent: -12, cornerRadius: null }, { length: 20, gradePercent: 0, cornerRadius: 10 }, { length: 80, gradePercent: 0, cornerRadius: null }], grip: 0.7, brakeGrip: 0.6, timeLimit: 90 },
  { title: "Uphill finish", goal: "Down, round a bend, then a long climb. Low gear! Under 90 s.", pieces: [{ length: 250, gradePercent: -10, cornerRadius: null }, { length: 30, gradePercent: 0, cornerRadius: 18 }, { length: 200, gradePercent: 5, cornerRadius: null }], grip: 0.7, brakeGrip: 0.6, timeLimit: 90 },
  { title: "Gravel track", goal: "Loose gravel: the tyres grip only half as well. Under 80 s.", pieces: [{ length: 250, gradePercent: -8, cornerRadius: null }, { length: 30, gradePercent: 0, cornerRadius: 16 }, { length: 200, gradePercent: -4, cornerRadius: null }, { length: 25, gradePercent: 0, cornerRadius: 12 }, { length: 60, gradePercent: 0, cornerRadius: null }], grip: 0.35, brakeGrip: 0.3, timeLimit: 80 },
  { title: "Speed run", goal: "One steep straight and a single wide bend. Fast! Under 45 s.", pieces: [{ length: 400, gradePercent: -15, cornerRadius: null }, { length: 50, gradePercent: 0, cornerRadius: 40 }, { length: 100, gradePercent: 0, cornerRadius: null }], grip: 0.7, brakeGrip: 0.6, timeLimit: 45 },
  { title: "Icy morning", goal: "Frost on the road: very little grip. Take it slowly round the bends. Under 110 s.", pieces: [{ length: 200, gradePercent: -8, cornerRadius: null }, { length: 30, gradePercent: 0, cornerRadius: 20 }, { length: 200, gradePercent: -6, cornerRadius: null }, { length: 30, gradePercent: 0, cornerRadius: 15 }, { length: 100, gradePercent: 0, cornerRadius: null }], grip: 0.2, brakeGrip: 0.15, timeLimit: 110 },
  { title: "Grand descent", goal: "The whole mountain: steep straights, four bends and a climb at the end. Under 120 s.", pieces: [{ length: 300, gradePercent: -12, cornerRadius: null }, { length: 25, gradePercent: -4, cornerRadius: 12 }, { length: 250, gradePercent: -10, cornerRadius: null }, { length: 25, gradePercent: 0, cornerRadius: 15 }, { length: 200, gradePercent: -8, cornerRadius: null }, { length: 25, gradePercent: 0, cornerRadius: 10 }, { length: 150, gradePercent: -6, cornerRadius: null }, { length: 30, gradePercent: 0, cornerRadius: 20 }, { length: 150, gradePercent: 4, cornerRadius: null }], grip: 0.6, brakeGrip: 0.5, timeLimit: 120 },
];

export const hillLength = (hill: Hill) => hill.pieces.reduce((sum, piece) => sum + piece.length, 0);

export function pieceAt(hill: Hill, distance: number): { piece: Piece; start: number } {
  let start = 0;
  for (const piece of hill.pieces) {
    if (distance < start + piece.length) return { piece, start };
    start += piece.length;
  }
  return { piece: hill.pieces[hill.pieces.length - 1] as Piece, start: start - (hill.pieces[hill.pieces.length - 1] as Piece).length };
}

/** The bend you are in or the next one ahead: where it starts and its radius. */
export function nextBend(hill: Hill, distance: number): { start: number; radius: number } | null {
  let start = 0;
  for (const piece of hill.pieces) {
    if (piece.cornerRadius !== null && start + piece.length > distance) return { start, radius: piece.cornerRadius };
    start += piece.length;
  }
  return null;
}

/** Fastest speed through a bend before the tyres slide: friction supplies the centripetal force, v = √(μ g R). */
export const cornerLimit = (grip: number, radius: number) => Math.sqrt(grip * STANDARD_GRAVITY * radius);

/** Top speed you can pedal in a gear at 90 rpm, and the largest push the gear gives. */
export function gearFacts(gear: number) {
  const rear = REAR_TEETH[Math.min(REAR_TEETH.length - 1, Math.max(0, Math.round(gear) - 1))] as number;
  return {
    topSpeed: calculateBicycleSpeed(CADENCE, FRONT_TEETH, rear, WHEEL_CIRCUMFERENCE),
    maxForce: calculateDriveForce(calculateWheelTorque(PEDAL_TORQUE, FRONT_TEETH, rear), WHEEL_CIRCUMFERENCE / (2 * Math.PI)),
  };
}

export interface Ride { readonly distance: number; readonly speed: number; readonly time: number; readonly crashed: boolean }

export function rideBike(level: number, state: Ride, pedalling: boolean, braking: boolean, gear: number, dt: number): Ride {
  const hill = HILLS[level] as Hill;
  const { piece } = pieceAt(hill, state.distance);
  const grade = piece.gradePercent / 100;
  const resist = calculateResistiveForce(state.speed, { massKg: MASS, rollingResistance: ROLLING, dragArea: DRAG_AREA, grade });
  const facts = gearFacts(gear);
  const drive = pedalling && state.speed < facts.topSpeed ? Math.min(facts.maxForce, PEDAL_POWER / Math.max(state.speed, 0.5)) : 0;
  const brake = braking && state.speed > 0 ? hill.brakeGrip * MASS * STANDARD_GRAVITY * Math.cos(Math.atan(grade)) : 0;
  const speed = Math.max(0, state.speed + ((drive - resist - brake) / MASS) * dt);
  const distance = state.distance + speed * dt;
  const crashed = piece.cornerRadius !== null && speed > cornerLimit(hill.grip, piece.cornerRadius);
  return { distance, speed, time: state.time + dt, crashed };
}


// ---------- the snow slopes ----------

export interface SnowSlope {
  readonly title: string;
  readonly goal: string;
  readonly kind: "run-out" | "slip";
}

export const SNOW: readonly SnowSlope[] = Object.freeze([
  { title: "Sled run-out", kind: "run-out", goal: "Choose how far up the 15° snow slope the sled starts, so that it glides to a stop in the zone." },
  { title: "When does it slip?", kind: "slip", goal: "Tilt the snow slope until the sled just starts to slide by itself, no more than half a degree steeper than needed." },
]);

export const RUNOUT_SLOPE = 15;
export const ZONE = 30;
export const ZONE_HALF = 1.5;
export const SLIP_MARGIN = 0.5;
export const SLIP_SLOPE_LENGTH = 12;

export const LEVEL_COUNT = HILLS.length + SNOW.length;
export const snowOf = (level: number): SnowSlope | null => SNOW[level - HILLS.length] ?? null;
const titleOf = (level: number) => snowOf(level) ?? (HILLS[level] as Hill);

export const sledRange = (kind: SnowSlope["kind"]) => (kind === "run-out" ? { low: 2, high: 12, step: 0.1, start: 3 } : { low: 3, high: 15, step: 0.1, start: 4 });

/** What a sled setting does: whether it slides at all, and how far along the flat it stops. */
export function runSled(kind: SnowSlope["kind"], setting: number) {
  const angle = kind === "slip" ? setting : RUNOUT_SLOPE;
  const length = kind === "slip" ? SLIP_SLOPE_LENGTH : setting;
  const slides = angle >= calculateCriticalAngle(SLED_ON_SNOW);
  const acceleration = slides ? calculateSlopeAcceleration(angle, SLED_ON_SNOW.kineticCoefficient) : 0;
  const speed = slides ? calculateSpeedAtBottom(length, angle, SLED_ON_SNOW.kineticCoefficient) : 0;
  return { angle, length, slides, acceleration, speed, glide: calculateRunOutDistance(speed, SLED_ON_SNOW.kineticCoefficient) };
}

export function judgeSled(kind: SnowSlope["kind"], setting: number): { readonly won: boolean; readonly message: string } {
  const run = runSled(kind, setting);
  if (kind === "slip") {
    const critical = calculateCriticalAngle(SLED_ON_SNOW);
    if (!run.slides) return { won: false, message: `At ${setting.toFixed(1)}° static friction still holds the sled.` };
    const won = setting <= critical + SLIP_MARGIN;
    return { won, message: won ? `It slips at ${setting.toFixed(1)}°: the pull down the slope just beats static friction.` : `The sled slides, but ${setting.toFixed(1)}° is well past the angle where it first would.` };
  }
  const off = run.glide - ZONE;
  const won = Math.abs(off) <= ZONE_HALF;
  return { won, message: won ? `Stopped ${run.glide.toFixed(1)} m along the flat, in the zone!` : `The sled glided ${run.glide.toFixed(1)} m, ${off > 0 ? "past" : "short of"} the zone at ${ZONE} m.` };
}

const slideSeconds = (kind: SnowSlope["kind"], setting: number) => {
  const run = runSled(kind, setting);
  return run.slides ? run.speed / run.acceleration + run.speed / (SLED_ON_SNOW.kineticCoefficient * STANDARD_GRAVITY) : 0;
};
/** Where the sled is `t` seconds after release: metres down the slope, then metres along the flat. */
export function sledAt(kind: SnowSlope["kind"], setting: number, t: number): { readonly down: number; readonly flat: number } {
  const run = runSled(kind, setting);
  if (!run.slides) return { down: 0, flat: 0 };
  const onSlope = run.speed / run.acceleration;
  if (t <= onSlope) return { down: 0.5 * run.acceleration * t * t, flat: 0 };
  const braking = SLED_ON_SNOW.kineticCoefficient * STANDARD_GRAVITY;
  const after = Math.min(t - onSlope, run.speed / braking);
  return { down: run.length, flat: run.speed * after - 0.5 * braking * after * after };
}
/** The long glides are shown at three times real speed. */
export const SLED_PLAYBACK = 3;

// ---------- the stage ----------

export const profileOf = (hill: Hill) => {
  const points = [{ s: 0, h: 0 }];
  for (const piece of hill.pieces) {
    const last = points.at(-1)!;
    points.push({ s: last.s + piece.length, h: last.h + (piece.length * piece.gradePercent) / 100 });
  }
  return points;
};
/** The stage point of a place `distance` metres along a hill's road. */
export function roadSpot(hill: Hill, distance: number) {
  const points = profileOf(hill);
  const total = hillLength(hill);
  const at = Math.min(total, Math.max(0, distance));
  const i = Math.max(1, points.findIndex((point) => point.s >= at));
  const a = points[i - 1]!;
  const b = points[i]!;
  const height = a.h + ((b.h - a.h) * (at - a.s)) / (b.s - a.s);
  const high = Math.max(...points.map((point) => point.h));
  const low = Math.min(...points.map((point) => point.h));
  return { x: 40 + (at / total) * 880, y: 130 + ((high - height) / Math.max(1, high - low)) * 300 };
}

export const SNOW_PX = 16;
export const SLOPE_FOOT = { x: 260, y: 430 };
export function slopeSpot(angle: number, fromFoot: number) {
  const radians = (angle * Math.PI) / 180;
  return { x: SLOPE_FOOT.x - fromFoot * Math.cos(radians) * SNOW_PX, y: SLOPE_FOOT.y - fromFoot * Math.sin(radians) * SNOW_PX };
}

// ---------- state ----------

export const caseOf = (level: number): TuneCase | null => GEAR_CASES[level - LEVEL_COUNT] ?? null;

export interface BikeState extends Ride {
  readonly level: number;
  readonly gear: number;
  readonly pedalling: boolean;
  readonly braking: boolean;
  /** The snow slopes' setting, and whether the sled has been let go. */
  readonly setting: number;
  readonly released: boolean;
  readonly dragging: boolean;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
  /** Set on the gearing levels instead of the road or snow. */
  readonly lab: CaseState | null;
}

export function createBike(level: number): BikeState {
  const snow = snowOf(level);
  const found = caseOf(level);
  return { level, distance: 0, speed: 0, time: 0, crashed: false, gear: 3, pedalling: false, braking: false, setting: snow ? sledRange(snow.kind).start : 0, released: false, dragging: false, events: [], lab: found && createCase(found) };
}

function addEvent(events: BikeState["events"], effect: SoundEffect): BikeState["events"] {
  return [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8);
}

const finished = (state: BikeState, level: number) => state.distance >= hillLength(HILLS[level] as Hill);

function stepSnow(state: BikeState, input: ArcadeInput, dt: number, kind: SnowSlope["kind"]): BikeState {
  if (state.released) {
    const end = slideSeconds(kind, state.setting) + 0.5;
    if (state.time >= end) return state;
    const time = state.time + dt * SLED_PLAYBACK;
    return { ...state, time, events: time >= end ? addEvent(state.events, judgeSled(kind, state.setting).won ? "star" : "pop") : state.events };
  }
  const range = sledRange(kind);
  const snap = (value: number) => Math.round(Math.min(range.high, Math.max(range.low, value)) * 10) / 10;
  let { setting, dragging } = state;
  if (input.pressed.has("higher")) setting = snap(setting + range.step);
  if (input.pressed.has("lower")) setting = snap(setting - range.step);
  const pointer = input.pointer;
  if (input.pressed.has(POINTER_DOWN) && pointer) dragging = true;
  if (dragging && pointer) {
    const across = (SLOPE_FOOT.x - pointer.x) / SNOW_PX;
    const up = (SLOPE_FOOT.y - pointer.y) / SNOW_PX;
    // Drag the sled up the slope, or drag the top of the slope to tilt it.
    if (kind === "run-out") setting = snap(across / Math.cos((RUNOUT_SLOPE * Math.PI) / 180));
    else if (across > 2) setting = snap((Math.atan2(up, across) * 180) / Math.PI);
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  const next = { ...state, setting, dragging };
  return input.pressed.has("release") ? { ...next, released: true, time: 0, dragging: false, events: addEvent(state.events, "whoosh") } : next;
}

export function stepBike(state: BikeState, input: ArcadeInput, dt: number, level: number): BikeState {
  const found = caseOf(level);
  if (found) {
    const { next, tested } = stepCase(found, state.lab!, input, dt, "release");
    return { ...state, lab: next, events: tested ? addSound(state.events, next.judged!.ok ? "win" : "lose") : state.events };
  }
  const snow = snowOf(level);
  if (snow) return stepSnow(state, input, dt, snow.kind);
  const hill = HILLS[level] as Hill;
  if (state.crashed || finished(state, level) || state.time > hill.timeLimit) return state;
  let { gear } = state;
  if (input.pressed.has("higher")) gear = Math.min(REAR_TEETH.length, gear + 1);
  if (input.pressed.has("lower")) gear = Math.max(1, gear - 1);
  // A finger on the right half of the road pedals; on the left half it brakes.
  const touch = input.pointer?.down ? input.pointer : null;
  const braking = input.held.has("brake") || (touch !== null && touch.x < 480);
  const pedalling = !braking && (input.held.has("pedal") || (touch !== null && touch.x >= 480));
  const ride = rideBike(level, state, pedalling, braking, gear, dt);
  let events = gear !== state.gear ? addEvent(state.events, "tap") : state.events;
  if (ride.crashed) events = addEvent(events, "splash");
  else if (ride.distance >= hillLength(hill)) events = addEvent(events, ride.time <= hill.timeLimit ? "star" : "lose");
  return { ...state, ...ride, gear, pedalling, braking, events };
}

export function bikeVerdict(state: BikeState, level: number) {
  const found = caseOf(level);
  if (found) return caseVerdict(found, state.lab!);
  const snow = snowOf(level);
  if (snow) {
    if (!state.released) return { status: "playing" as const, message: snow.goal };
    if (state.time < slideSeconds(snow.kind, state.setting) + 0.5) return { status: "playing" as const, message: "Watch the sled…" };
    const result = judgeSled(snow.kind, state.setting);
    return { status: result.won ? ("won" as const) : ("lost" as const), message: result.message };
  }
  const hill = HILLS[level] as Hill;
  if (state.crashed) return { status: "lost" as const, message: "Skid! You took the bend too fast and slid off the road. Brake earlier." };
  if (finished(state, level)) return state.time <= hill.timeLimit ? { status: "won" as const, message: `Finished in ${state.time.toFixed(1)} s!` } : { status: "lost" as const, message: `Finished in ${state.time.toFixed(1)} s: slower than ${hill.timeLimit} s.` };
  if (state.time > hill.timeLimit) return { status: "lost" as const, message: "Out of time." };
  const bend = nextBend(hill, state.distance);
  return { status: "playing" as const, message: bend ? `Bend in ${Math.max(0, bend.start - state.distance).toFixed(0)} m: safe up to ${cornerLimit(hill.grip, bend.radius).toFixed(1)} m/s.` : "Pedal for the finish!" };
}

export const bikeDownhill: ArcadeRules<BikeState> = {
  id: "bike-downhill",
  title: "Bike Downhill Race",
  worldId: "everyday",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Hold the right half of the road to pedal (Up) and the left half to brake (Space). Left and Right change gear: low gears push hard, high gears go faster. On snow, drag the slope and press Release (Enter). In the last three levels, drag (or use the arrow keys) to set your answer, then Release to test it.",
  levels: [...Array.from({ length: LEVEL_COUNT }, (_, level) => ({ id: `hill-${level + 1}`, title: titleOf(level).title, goal: titleOf(level).goal })), ...GEAR_CASES.map(({ id, title, goal }) => ({ id, title, goal }))],
  actions: [
    { id: "lower", label: "◀ Lower", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "higher", label: "Higher ▶", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "brake", label: "Brake", keys: [" ", "ArrowDown", "s", "S"], hold: true, touchButton: true },
    { id: "pedal", label: "Pedal", keys: ["ArrowUp", "w", "W"], hold: true, touchButton: true },
    { id: "release", label: "Release!", keys: ["Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: createBike,
  step: stepBike,
  verdict: bikeVerdict,
  stars: (state, level) => {
    if (state.lab) return caseStars(state.lab);
    const snow = snowOf(level);
    if (snow) {
      if (snow.kind === "slip") return state.setting <= calculateCriticalAngle(SLED_ON_SNOW) + 0.2 ? 3 : 2;
      const off = Math.abs(runSled(snow.kind, state.setting).glide - ZONE);
      return off <= 0.5 ? 3 : off <= 1 ? 2 : 1;
    }
    const hill = HILLS[level] as Hill;
    return state.time <= hill.timeLimit * 0.8 ? 3 : state.time <= hill.timeLimit * 0.9 ? 2 : 1;
  },
  hud: (state, level) => {
    if (state.lab) return { lives: CASE_TRIES - state.lab.shots, maxLives: CASE_TRIES };
    const snow = snowOf(level);
    if (snow) {
      const range = sledRange(snow.kind);
      return { meter: { label: snow.kind === "slip" ? "Tilt" : "Start", value: (state.setting - range.low) / (range.high - range.low), text: snow.kind === "slip" ? `${state.setting.toFixed(1)}°` : `${state.setting.toFixed(1)} m up` } };
    }
    return { meter: { label: "Speed", value: Math.min(1, state.speed / 20), text: `${state.speed.toFixed(1)} m/s · gear ${state.gear}` } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const found = caseOf(level);
    if (found) return `${found.goal} Set to: ${found.text(state.lab!.tune.values.value)}. ${CASE_TRIES - state.lab!.shots} tries left.`;
    const snow = snowOf(level);
    if (snow) return snow.kind === "slip" ? `A sled on a snow slope tilted ${state.setting.toFixed(1)} degrees. ${state.released ? judgeSled(snow.kind, state.setting).message : "Not released yet."}` : `A sled ${state.setting.toFixed(1)} metres up a ${RUNOUT_SLOPE} degree snow slope; the finish zone is ${ZONE} metres along the flat. ${state.released ? "Released." : "Not released yet."}`;
    const hill = HILLS[level] as Hill;
    const bend = nextBend(hill, state.distance);
    return `${state.distance.toFixed(0)} of ${hillLength(hill)} metres down the hill at ${state.speed.toFixed(1)} metres per second in gear ${state.gear} after ${state.time.toFixed(1)} of ${hill.timeLimit} seconds. ${bend ? `A bend starts in ${Math.max(0, bend.start - state.distance).toFixed(0)} metres, safe up to ${cornerLimit(hill.grip, bend.radius).toFixed(1)} metres per second.` : "No more bends."}`;
  },
  science: {
    idea: "Going round a bend needs a sideways force that only the friction of the tyres can give, and it grows with the square of the speed, so every bend has a top speed. Brakes work through friction too, so they need distance. On a slope, static friction holds a sled until the slope is steep enough, then the weaker kinetic friction acts as it slides.",
    formula: "Bend: v ≤ √(μgR).  Braking distance v² / (2μg).  Slip: tan θ = μ_s.  Sliding: a = g (sin θ − μ_k cos θ).",
    explain: (state, level) => {
      const found = caseOf(level);
      if (found) return found.explain(state.lab!.judged?.value ?? state.lab!.tune.values.value);
      const snow = snowOf(level);
      if (snow) {
        const run = runSled(snow.kind, state.setting);
        const items = [{ label: "Snow friction", value: `static ${SLED_ON_SNOW.staticCoefficient}, kinetic ${SLED_ON_SNOW.kineticCoefficient}` }, { label: "Slope", value: `${run.angle.toFixed(1)}°` }];
        if (state.released) items.push({ label: "Speed at the bottom", value: `${run.speed.toFixed(2)} m/s` }, { label: "Glide on the flat", value: `${run.glide.toFixed(1)} m` });
        return items;
      }
      const hill = HILLS[level] as Hill;
      const facts = gearFacts(state.gear);
      return [
        { label: "Tyre grip in bends", value: `μ = ${hill.grip}` },
        { label: "Braking distance now", value: `${(state.speed ** 2 / (2 * hill.brakeGrip * STANDARD_GRAVITY)).toFixed(1)} m` },
        { label: "This gear", value: `pedal up to ${facts.topSpeed.toFixed(1)} m/s, push ${facts.maxForce.toFixed(0)} N` },
        { label: "Time", value: `${state.time.toFixed(1)} s of ${hill.timeLimit} s` },
      ];
    },
    assumptions: "An 80 kg rider and bike, rolling resistance 0.008, a drag area of 0.5 m², brakes giving a friction of μ_brake·m·g, bends taken at a steady radius with tyre grip μ, 250 W of pedalling at 90 rpm with 40 N·m on the pedals. The road is drawn as a side view with heights stretched. Sleds use dry friction with constant coefficients, no air, and lose no speed at the foot of the slope; long glides play at three times real speed. The gearing levels assume steady speed in still air, a 97 % efficient drivetrain, and a rolling resistance of 0.005 uphill and 0.004 on the flat.",
  },
};
