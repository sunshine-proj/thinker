import { POINTER_DOWN, POINTER_UP, type ArcadeInput, type ArcadeRules } from "../../../game-engine/play3d/arcadeTypes";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { SHAPE_FACTORS, SHAPE_NAMES, calculateRollingAcceleration, calculateRollingTime, calculateSpinAfterChange, type RollingShape } from "../../../physics/mechanics";

/**
 * Rolling Race (ROADMAP task 280): shapes race down two ramps. How the mass is spread decides the acceleration; mass
 * and size cancel. Some races are tied with a head start or by tilting your ramp, some by picking the right shape, and
 * two use a spinning skater whose arms you draw in or out (angular momentum stays the same).
 */
export interface Racer {
  readonly shape: RollingShape;
  readonly kg: number;
  /** Drawn radius in metres; it cancels out of the motion. */
  readonly radius: number;
}

const racer = (shape: RollingShape, kg = 1, radius = 0.12): Racer => ({ shape, kg, radius });

export type RaceSpec =
  | { readonly kind: "head-start"; readonly rival: Racer; readonly mine: Racer; readonly length: number; readonly slope: number }
  | { readonly kind: "tilt"; readonly rival: Racer; readonly mine: Racer; readonly length: number; readonly slope: number }
  | { readonly kind: "pace"; readonly mine: Racer; readonly length: number; readonly seconds: number }
  | { readonly kind: "pick"; readonly rivals: readonly Racer[]; readonly rack: readonly Racer[]; readonly length: number; readonly slope: number; readonly want: "first" | "tie" | "between" }
  | { readonly kind: "skater"; readonly targetSpin: number; readonly startArms: number };

export interface Race {
  readonly title: string;
  readonly goal: string;
  readonly spec: RaceSpec;
}

const RACK: readonly Racer[] = [racer("hoop", 0.3, 0.1), racer("hollow-sphere", 1, 0.14), racer("disc", 3, 0.16), racer("solid-sphere", 0.5, 0.09)];
const HEAVY_RACK: readonly Racer[] = [racer("disc", 0.1, 0.07), racer("solid-sphere", 5, 0.18), racer("hoop", 5, 0.18), racer("hollow-sphere", 0.1, 0.07)];

export const RACES: readonly Race[] = Object.freeze([
  { title: "Hoop against disc", goal: "Drag your hoop down the ramp until it ties with the disc.", spec: { kind: "head-start", rival: racer("disc"), mine: racer("hoop"), length: 3, slope: 10 } },
  { title: "Beat the disc", goal: "Pick a shape from the rack that reaches the bottom before the disc.", spec: { kind: "pick", rivals: [racer("disc")], rack: RACK, length: 3, slope: 10, want: "first" } },
  { title: "Hoop against ball", goal: "A solid ball is quicker still. How much of a head start does the hoop need now?", spec: { kind: "head-start", rival: racer("solid-sphere"), mine: racer("hoop"), length: 3, slope: 10 } },
  { title: "Twin of a marble", goal: "Pick the racer that ties with the little ball. Does mass or size matter?", spec: { kind: "pick", rivals: [racer("solid-sphere", 0.05, 0.06)], rack: HEAVY_RACK, length: 3, slope: 10, want: "tie" } },
  { title: "The ball on time", goal: "Tilt the ramp so your solid ball rolls 2 m in exactly 1.5 s.", spec: { kind: "pace", mine: racer("solid-sphere"), length: 2, seconds: 1.5 } },
  { title: "Spin up", goal: "Pull the skater's arms in until they spin in time with the music box.", spec: { kind: "skater", targetSpin: 2.85, startArms: 0.8 } },
  { title: "Close shapes", goal: "A hollow ball and a disc: only a small head start separates them.", spec: { kind: "head-start", rival: racer("disc"), mine: racer("hollow-sphere"), length: 3, slope: 10 } },
  { title: "Catch the ball", goal: "Tilt your own ramp so that your hoop ties with the ball on the other.", spec: { kind: "tilt", rival: racer("solid-sphere"), mine: racer("hoop"), length: 3, slope: 10 } },
  { title: "Second place", goal: "Pick a shape that finishes after the solid ball but before the hollow ball.", spec: { kind: "pick", rivals: [racer("solid-sphere"), racer("hollow-sphere")], rack: [racer("hoop"), racer("disc"), racer("solid-sphere"), racer("hollow-sphere")], length: 3, slope: 10, want: "between" } },
  { title: "Slow it down", goal: "The music box turns more slowly now. Where must the skater's arms be?", spec: { kind: "skater", targetSpin: 0.5, startArms: 0.3 } },
]);

export const raceOf = (level: number): Race => RACES[Math.min(RACES.length - 1, Math.max(0, level))] as Race;

/** The skater: body I = 1 kg·m², plus a 2 kg weight in each hand at the arms' reach r. */
export const SKATER = Object.freeze({ body: 1, hand: 2, momentumSpin: 1, spinTolerance: 0.15 });
export const skaterInertia = (arms: number) => SKATER.body + 2 * SKATER.hand * arms ** 2;
/** Spin rate, rev/s, after moving the arms: the skater starts each level at 1 rev/s. */
export const skaterSpin = (startArms: number, arms: number) => calculateSpinAfterChange(skaterInertia(startArms), SKATER.momentumSpin, skaterInertia(arms));

export const TIE_SECONDS = 0.02;
export const PACE_SECONDS = 0.03;

interface Range {
  readonly low: number;
  readonly high: number;
  readonly step: number;
}
export function rangeOf(level: number): Range {
  const { spec } = raceOf(level);
  if (spec.kind === "head-start") return { low: 0, high: 1.6, step: 0.02 };
  if (spec.kind === "tilt" || spec.kind === "pace") return { low: 4, high: 24, step: 0.2 };
  if (spec.kind === "pick") return { low: 0, high: spec.rack.length - 1, step: 1 };
  return { low: 0.15, high: 0.9, step: 0.05 };
}
const startValue = (level: number): number => {
  const { spec } = raceOf(level);
  return spec.kind === "head-start" ? 0 : spec.kind === "tilt" ? spec.slope : spec.kind === "pace" ? 6 : spec.kind === "pick" ? 0 : spec.startArms;
};

export interface Lane {
  readonly racer: Racer;
  readonly slope: number;
  /** Distance already covered at the start, m. */
  readonly head: number;
  readonly mine: boolean;
}

/** The lanes for a setting: the rivals first, yours last. */
export function lanesOf(level: number, value: number): readonly Lane[] {
  const { spec } = raceOf(level);
  const lane = (who: Racer, slope: number, mine = false, head = 0): Lane => ({ racer: who, slope, head, mine });
  if (spec.kind === "head-start") return [lane(spec.rival, spec.slope), lane(spec.mine, spec.slope, true, value)];
  if (spec.kind === "tilt") return [lane(spec.rival, spec.slope), lane(spec.mine, value, true)];
  if (spec.kind === "pace") return [lane(spec.mine, value, true)];
  if (spec.kind === "pick") return [...spec.rivals.map((rival) => lane(rival, spec.slope)), lane(spec.rack[Math.round(value)]!, spec.slope, true)];
  return [];
}
export const lengthOf = (level: number): number => {
  const { spec } = raceOf(level);
  return spec.kind === "skater" ? 0 : spec.length;
};
export const finishTime = (level: number, lane: Lane): number => calculateRollingTime(lengthOf(level) - lane.head, SHAPE_FACTORS[lane.racer.shape], lane.slope);
/** Metres a lane's racer has covered after `t` seconds, from its starting mark. */
export const rolled = (level: number, lane: Lane, t: number): number => Math.min(lengthOf(level) - lane.head, 0.5 * calculateRollingAcceleration(SHAPE_FACTORS[lane.racer.shape], lane.slope) * t * t);

export function judge(level: number, value: number): { readonly won: boolean; readonly message: string } {
  const { spec } = raceOf(level);
  if (spec.kind === "skater") {
    const spin = skaterSpin(spec.startArms, value);
    const won = Math.abs(spin - spec.targetSpin) <= SKATER.spinTolerance;
    return { won, message: won ? `${spin.toFixed(2)} rev/s: in time with the music box!` : `${spin.toFixed(2)} rev/s, ${spin > spec.targetSpin ? "faster than the music box: stretch the arms out" : "slower than the music box: pull the arms in"}.` };
  }
  const lanes = lanesOf(level, value);
  const mine = finishTime(level, lanes.at(-1)!);
  if (spec.kind === "pace") {
    const won = Math.abs(mine - spec.seconds) <= PACE_SECONDS;
    return { won, message: won ? `${mine.toFixed(2)} s: right on time!` : `${mine.toFixed(2)} s, ${mine > spec.seconds ? "too slow: steepen the ramp" : "too fast: make it gentler"}.` };
  }
  const rivals = lanes.slice(0, -1).map((lane) => finishTime(level, lane));
  const best = Math.min(...rivals);
  if (spec.kind === "pick" && spec.want === "first") {
    const won = mine < best - TIE_SECONDS;
    return { won, message: won ? `You win by ${(best - mine).toFixed(2)} s!` : mine <= best + TIE_SECONDS ? "A dead heat, but you needed to win." : `Beaten by ${(mine - best).toFixed(2)} s.` };
  }
  if (spec.kind === "pick" && spec.want === "between") {
    const won = mine > best + TIE_SECONDS && mine < Math.max(...rivals) - TIE_SECONDS;
    return { won, message: won ? "Second place, exactly as planned!" : mine <= best + TIE_SECONDS ? "Too quick: you did not finish after the ball." : "Too slow: the hollow ball was not behind you." };
  }
  const won = Math.abs(mine - best) <= TIE_SECONDS;
  return { won, message: won ? `A dead heat: ${Math.abs(mine - best).toFixed(3)} s apart.` : `Your ${SHAPE_NAMES[lanes.at(-1)!.racer.shape].toLowerCase()} ${mine < best ? "won" : "lost"} by ${Math.abs(mine - best).toFixed(2)} s.` };
}

// ---------- the stage ----------

export const PX_PER_M = 220;
export const RAMP_X = 150;
export const laneTop = (index: number, count: number) => ({ x: RAMP_X, y: count > 2 ? 110 + index * 125 : 125 + index * 190 });
export function laneSpot(level: number, lanes: readonly Lane[], index: number, metres: number) {
  const top = laneTop(index, lanes.length);
  const angle = (lanes[index]!.slope * Math.PI) / 180;
  // Distances are measured down the slope; a head start counts from the top.
  const scale = lengthOf(level) < 2.5 ? PX_PER_M * 1.4 : PX_PER_M;
  return { x: top.x + metres * Math.cos(angle) * scale, y: top.y + metres * Math.sin(angle) * scale };
}
/** The rack stands past the ramps on the right, clear of the touch buttons along the bottom. */
export const rackSpot = (index: number) => ({ x: 875, y: 195 + index * 85 });
export const SKATER_AT = { x: 330, y: 300 };
export const ARM_PX = 190;

export interface RaceState {
  readonly level: number;
  readonly value: number;
  readonly dragging: boolean;
  readonly phase: "setting" | "racing" | "done";
  readonly time: number;
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

export function createRace(level: number): RaceState {
  return { level, value: startValue(level), dragging: false, phase: "setting", time: 0, events: [] };
}

function addEvent(events: RaceState["events"], effect: SoundEffect): RaceState["events"] {
  return [...events, { id: (events.at(-1)?.id ?? 0) + 1, effect }].slice(-8);
}

const snap = (level: number, value: number) => {
  const { low, high, step } = rangeOf(level);
  return Math.round(Math.min(high, Math.max(low, Math.round(value / step) * step)) * 1000) / 1000;
};
const SPIN_SECONDS = 3;
export const duration = (level: number, value: number): number => (raceOf(level).spec.kind === "skater" ? SPIN_SECONDS : Math.max(...lanesOf(level, value).map((lane) => finishTime(level, lane))) + 0.4);

export function stepRace(state: RaceState, input: ArcadeInput, dt: number, level: number): RaceState {
  const { spec } = raceOf(level);
  if (state.phase === "done") return state;
  if (state.phase === "racing") {
    const time = state.time + dt;
    if (time < duration(level, state.value)) return { ...state, time };
    return { ...state, time, phase: "done", events: addEvent(state.events, judge(level, state.value).won ? "star" : "lose") };
  }
  let { value, dragging } = state;
  const { step } = rangeOf(level);
  if (input.pressed.has("more")) value = snap(level, value + step);
  if (input.pressed.has("less")) value = snap(level, value - step);
  const pointer = input.pointer;
  if (spec.kind === "pick") {
    if (input.pressed.has(POINTER_DOWN) && pointer) {
      const picked = spec.rack.findIndex((_, i) => Math.hypot(rackSpot(i).x - pointer.x, rackSpot(i).y - pointer.y) < 42);
      if (picked >= 0) value = picked;
    }
  } else {
    if (input.pressed.has(POINTER_DOWN) && pointer) dragging = true;
    if (dragging && pointer) {
      const lanes = lanesOf(level, value);
      const top = lanes.length ? laneTop(lanes.length - 1, lanes.length) : SKATER_AT;
      if (spec.kind === "head-start") {
        const angle = (spec.slope * Math.PI) / 180;
        value = snap(level, ((pointer.x - top.x) * Math.cos(angle) + (pointer.y - top.y) * Math.sin(angle)) / PX_PER_M);
      } else if (spec.kind === "skater") value = snap(level, Math.abs(pointer.x - SKATER_AT.x) / ARM_PX);
      else if (pointer.x > top.x + 60) value = snap(level, (Math.atan2(pointer.y - top.y, pointer.x - top.x) * 180) / Math.PI);
    }
    if (input.pressed.has(POINTER_UP) || !pointer?.down) dragging = false;
  }
  const events = value !== state.value ? addEvent(state.events, "tap") : state.events;
  const next = { ...state, value, dragging, events };
  if (!input.pressed.has("go")) return next;
  return { ...next, dragging: false, phase: "racing", time: 0, events: addEvent(events, "whoosh") };
}

export function raceVerdict(state: RaceState, level: number) {
  if (state.phase === "setting") return { status: "playing" as const, message: raceOf(level).goal };
  if (state.phase === "racing") return { status: "playing" as const, message: raceOf(level).spec.kind === "skater" ? "Spinning…" : "They're off!" };
  const result = judge(level, state.value);
  return { status: result.won ? ("won" as const) : ("lost" as const), message: result.message };
}

const name = (who: Racer) => `${SHAPE_NAMES[who.shape].toLowerCase()} of ${who.kg} kg`;

export function settingText(level: number, value: number): string {
  const { spec } = raceOf(level);
  if (spec.kind === "head-start") return `Head start ${value.toFixed(2)} m`;
  if (spec.kind === "tilt" || spec.kind === "pace") return `Your ramp ${value.toFixed(1)}°`;
  if (spec.kind === "pick") return `Yours: ${name(spec.rack[Math.round(value)]!)}`;
  return `Arms ${value.toFixed(2)} m out`;
}

export const rollingRace: ArcadeRules<RaceState> = {
  id: "rolling-race",
  title: "Rolling Race",
  worldId: "mechanics",
  host: "pip",
  theme: "day",
  music: "sunny",
  howToPlay: "Drag your racer, your ramp or the skater's arms, or tap a shape in the rack. Keys: Left and Right adjust, Space starts.",
  levels: RACES.map((race, index) => ({ id: `race-${index + 1}`, title: race.title, goal: race.goal })),
  actions: [
    { id: "less", label: "◀ Less", keys: ["ArrowLeft", "a", "A"], touchButton: true },
    { id: "more", label: "More ▶", keys: ["ArrowRight", "d", "D"], touchButton: true },
    { id: "go", label: "Go!", keys: [" ", "Enter"], touchButton: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 120 },
  create: createRace,
  step: stepRace,
  verdict: raceVerdict,
  stars: (state, level) => {
    const { spec } = raceOf(level);
    if (spec.kind === "pick") return 3;
    if (spec.kind === "skater") return Math.abs(skaterSpin(spec.startArms, state.value) - spec.targetSpin) <= SKATER.spinTolerance / 2 ? 3 : 2;
    const lanes = lanesOf(level, state.value);
    const off = Math.abs(finishTime(level, lanes.at(-1)!) - (spec.kind === "pace" ? spec.seconds : finishTime(level, lanes[0]!)));
    const limit = spec.kind === "pace" ? PACE_SECONDS : TIE_SECONDS;
    return off <= limit / 3 ? 3 : off <= (2 * limit) / 3 ? 2 : 1;
  },
  hud: (state, level) => {
    const { low, high } = rangeOf(level);
    return { meter: { label: "Setting", value: (state.value - low) / (high - low || 1), text: settingText(level, state.value) } };
  },
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const { spec } = raceOf(level);
    if (spec.kind === "skater") return `A spinning skater with arms ${state.value.toFixed(2)} metres out, started at 1 revolution per second with arms ${spec.startArms} metres out. The music box turns at ${spec.targetSpin} revolutions per second.`;
    const lanes = lanesOf(level, state.value).map((lane) => `${lane.mine ? "Yours" : "Rival"}: ${name(lane.racer)} on a ${lane.slope.toFixed(1)} degree ramp${lane.head ? ` with a ${lane.head.toFixed(2)} metre head start` : ""}`);
    return `${raceOf(level).title}. ${lanes.join(". ")}. The ramps are ${lengthOf(level)} metres long. ${settingText(level, state.value)}.`;
  },
  science: {
    idea: "A rolling body shares its energy between moving along and spinning. The more of its mass is far from the axle, the more goes into spinning and the slower it rolls; mass and size themselves cancel out. A spinning skater keeps the same angular momentum, so pulling mass inwards makes them spin faster.",
    formula: "a = g sin θ / (1 + k): hoop k = 1, hollow ball 2/3, disc 1/2, solid ball 2/5.   Skater: I₁ω₁ = I₂ω₂.",
    explain: (state, level) => {
      const { spec } = raceOf(level);
      if (spec.kind === "skater") return [
        { label: "Moment of inertia", value: `${skaterInertia(state.value).toFixed(2)} kg·m² (at the start ${skaterInertia(spec.startArms).toFixed(2)})` },
        { label: "Spin", value: `${skaterSpin(spec.startArms, state.value).toFixed(2)} rev/s` },
      ];
      return lanesOf(level, state.value).map((lane) => ({ label: `${lane.mine ? "Yours" : "Rival"}: ${SHAPE_NAMES[lane.racer.shape]}`, value: state.phase === "done" ? `a = ${calculateRollingAcceleration(SHAPE_FACTORS[lane.racer.shape], lane.slope).toFixed(2)} m/s², ${finishTime(level, lane).toFixed(2)} s` : `k = ${SHAPE_FACTORS[lane.racer.shape].toFixed(2)}` }));
    },
    assumptions: "Rigid bodies rolling without slipping, with no rolling resistance or air drag. A head start moves a racer's starting mark down the ramp, from rest. Racers within 0.02 s tie. The skater has a body of 1 kg·m² and a 2 kg weight in each hand, spins without friction, and the work of moving the arms changes the spin energy.",
  },
};
