import { stepParticles, type Particle } from "../../../game-engine/arcade/art/motion";
import type { ArcadeRules } from "../../../game-engine/arcade/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning } from "../../../game-engine/play3d/stageTune";
import { addSound } from "../../../game-engine/play3d/tuneCase";
import type { SoundEffect } from "../../../services/audio/arcadeAudio";
import { DELAYED_NEUTRON_FRACTION, advancePointKinetics, calculateReactorPeriod, steadyKineticsState, type KineticsState } from "../../../physics/nuclear";

/**
 * Reactor Operator (ROADMAP task 312). Pull the control rods up or push them in by dragging, and settle the power on
 * the target without tripping the safety systems. Point kinetics with delayed neutrons (src/physics/nuclear).
 */
/** Reactivity with the rods fully withdrawn and the total rod worth. Critical at about 33 % insertion. */
const RHO_WITHDRAWN = 0.01;
const ROD_WORTH = 0.03;
export const CRITICAL_INSERTION = Math.round((RHO_WITHDRAWN / ROD_WORTH) * 1000) / 10;
export const TRIP_POWER = 1.2;
const MIN_PERIOD = 10;
export const HOLD_BAND = 0.05;
/** The reactor clock runs this much faster than real time. */
const CLOCK = 2;
/** The kinetics are stiff: they are integrated in steps no longer than this, s. */
const KINETICS_STEP = 0.005;
/** A level is lost if the target is not held within this many reactor seconds. */
export const SHIFT_SECONDS = 240;

export interface ReactorLevel { readonly title: string; readonly goal: string; readonly start: number; readonly target: number; readonly hold: number }

export const LEVELS: readonly ReactorLevel[] = Object.freeze([
  { title: "Power up", goal: "Raise the power from 10 % to 50 % and hold it there (± 5 %) for 10 s.", start: 0.1, target: 0.5, hold: 10 },
  { title: "Full power", goal: "Bring the reactor from 10 % to full power (100 % ± 5 %) and hold it for 15 s, without tripping.", start: 0.1, target: 1, hold: 15 },
  { title: "Power down", goal: "Reduce the power from 100 % to 20 % and hold it there for 10 s.", start: 1, target: 0.2, hold: 10 },
  { title: "Gentle start", goal: "Raise the power from 10 % to 30 % and hold it (± 5 %) for 10 s.", start: 0.1, target: 0.3, hold: 10 },
  { title: "Three quarters", goal: "From 10 % to 75 %, held for 15 s.", start: 0.1, target: 0.75, hold: 15 },
  { title: "Half down", goal: "From full power down to 50 %, held for 10 s.", start: 1, target: 0.5, hold: 10 },
  { title: "Steady hold", goal: "From 20 % up to 60 %, and hold it there for a long 30 s.", start: 0.2, target: 0.6, hold: 30 },
  { title: "Night setting", goal: "From 80 % down to a low 15 %, held for 15 s.", start: 0.8, target: 0.15, hold: 15 },
  { title: "Up from low", goal: "From just 5 % up to 90 %, without tripping, and hold for 15 s.", start: 0.05, target: 0.9, hold: 15 },
  { title: "Fine trim", goal: "From 40 % to 45 %: a small change, held for 20 s.", start: 0.4, target: 0.45, hold: 20 },
]);

export const reactorLevelOf = (level: number): ReactorLevel => LEVELS[Math.min(LEVELS.length - 1, Math.max(0, level))] as ReactorLevel;
export const reactivityFor = (insertion: number) => RHO_WITHDRAWN - (ROD_WORTH * insertion) / 100;

/** `rods` is how far they are in, %. Dragging up pulls them out. */
const KNOBS: Knobs<"rods"> = {
  rods: { minimum: 0, maximum: 100, step: 0.1, drag: { y: -0.1 }, keys: [["pull", "push", 0.1], ["pull-fast", "push-fast", 1]] },
};

export interface ReactorState extends KineticsState {
  readonly tune: Tuning<"rods">;
  readonly time: number;
  readonly held: number;
  readonly peak: number;
  readonly tripped: string | null;
  readonly periodSeconds: number;
  readonly history: readonly { readonly t: number; readonly p: number }[];
  readonly fx: readonly Particle[];
  readonly events: readonly { readonly id: number; readonly effect: SoundEffect }[];
}

function verdict(state: ReactorState, level: number) {
  const goal = reactorLevelOf(level);
  if (state.tripped) return { status: "lost" as const, message: state.tripped };
  if (state.held >= goal.hold) return { status: "won" as const, message: `Held at ${(state.power * 100).toFixed(1)} % for ${goal.hold} s.` };
  if (state.time >= SHIFT_SECONDS) return { status: "lost" as const, message: "The shift is over and the power never settled on the target. Return the rods near 33 % to hold it steady." };
  return { status: "playing" as const, message: state.held > 0 ? `On target for ${state.held.toFixed(0)} of ${goal.hold} s.` : goal.goal };
}

export const reactorOperator: ArcadeRules<ReactorState> = {
  id: "reactor-operator",
  title: "Reactor Operator",
  worldId: "nuclear",
  host: "nova",
  theme: "night",
  music: "night",
  howToPlay: "Drag up to pull the control rods out and down to push them in. Keys: Up and Down move them finely, Right and Left faster. The reactor trips if the power doubles too fast or passes 120 %.",
  levels: LEVELS.map((entry, index) => ({ id: `reactor-${index + 1}`, title: entry.title, goal: entry.goal })),
  actions: [
    { id: "pull", label: "Rods out", keys: ["ArrowUp", "w", "W"], hold: true, touchButton: true },
    { id: "push", label: "Rods in", keys: ["ArrowDown", "s", "S"], hold: true, touchButton: true },
    { id: "pull-fast", label: "Rods out fast", keys: ["ArrowRight"], hold: true },
    { id: "push-fast", label: "Rods in fast", keys: ["ArrowLeft"], hold: true },
  ],
  timing: { fixedTimeStepSeconds: 1 / 60 },
  create: (level) => {
    const start = reactorLevelOf(level).start;
    return { ...steadyKineticsState(start), tune: createTuning({ rods: CRITICAL_INSERTION }), time: 0, held: 0, peak: start, tripped: null, periodSeconds: Number.POSITIVE_INFINITY, history: [], fx: [], events: [] };
  },
  step(state, input, dt, level) {
    const goal = reactorLevelOf(level);
    if (state.tripped || state.held >= goal.hold || state.time >= SHIFT_SECONDS) return state;
    const tune = stepTuning(KNOBS, state.tune, input, dt);
    const rho = reactivityFor(tune.values.rods);
    const seconds = dt * CLOCK;
    const parts = Math.ceil(seconds / KINETICS_STEP);
    let next: KineticsState = { power: state.power, precursors: state.precursors };
    for (let i = 0; i < parts; i += 1) next = advancePointKinetics(next, rho, seconds / parts);
    const time = state.time + seconds;
    // Like a reactor's period meter, use the stable period set by the reactivity, not the millisecond prompt jump that
    // follows every rod movement.
    const periodSeconds = rho > 0 && rho < DELAYED_NEUTRON_FRACTION ? calculateReactorPeriod(rho) : Number.POSITIVE_INFINITY;
    const tripped = rho >= DELAYED_NEUTRON_FRACTION ? "Prompt-critical reactivity: automatic shutdown." : next.power > TRIP_POWER ? "Overpower trip above 120 %." : periodSeconds < MIN_PERIOD ? `Period trip: the power was rising too fast (period ${periodSeconds.toFixed(1)} s).` : null;
    const inBand = Math.abs(next.power - goal.target) <= HOLD_BAND * goal.target;
    const held = inBand ? state.held + seconds : 0;
    const history = Math.floor(time / 1) > Math.floor(state.time / 1) ? [...state.history.slice(-119), { t: time, p: next.power }] : state.history;
    let events = state.events;
    if (tripped) events = addSound(events, "lose");
    else if (held >= goal.hold) events = addSound(events, "win");
    else if (held > 0 && state.held === 0) events = addSound(events, "catch");
    return { ...next, tune, time, held, peak: Math.max(state.peak, next.power), tripped, periodSeconds, history, fx: stepParticles(state.fx, dt, 0, 1), events };
  },
  verdict,
  stars: (state, level) => {
    const goal = reactorLevelOf(level);
    const overshoot = goal.target > goal.start ? (state.peak - goal.target) / goal.target : 0;
    return overshoot <= 0.02 ? 3 : overshoot <= 0.05 ? 2 : 1;
  },
  hud: (state) => ({ meter: { label: "Power", value: Math.min(1, state.power / TRIP_POWER), text: `${(state.power * 100).toFixed(1)} %` } }),
  sounds: (state) => state.events,
  describe: (state, _input, level) => {
    const goal = reactorLevelOf(level);
    const period = Number.isFinite(state.periodSeconds) ? `, doubling time rising with period ${state.periodSeconds.toFixed(0)} seconds` : "";
    return `Reactor power ${(state.power * 100).toFixed(1)} percent, target ${(goal.target * 100).toFixed(0)}, rods ${state.tune.values.rods.toFixed(1)} percent in${period}.${state.tripped ? ` ${state.tripped}` : ""}`;
  },
  science: {
    idea: "Each fission releases neutrons that cause more fissions. With the rods about a third in, the chain reaction just keeps itself going. Pull them out a little and the power climbs, slowly, because a few of the neutrons arrive seconds late; that delay is what lets people control a reactor. Pull them too far and it would race in milliseconds, so the reactor shuts itself down long before.",
    formula: "dP/dt = ((ρ − β)/Λ) P + λC.  Multiplication k = 1/(1 − ρ).  Critical when ρ = 0.",
    explain: (state) => {
      const rho = reactivityFor(state.tune.values.rods);
      return [
        { label: "Power", value: `${(state.power * 100).toFixed(1)} %` },
        { label: "Reactivity ρ", value: `${rho.toFixed(5)} (β = ${DELAYED_NEUTRON_FRACTION})` },
        { label: "Multiplication k", value: (1 / (1 - rho)).toFixed(5) },
        { label: "Period", value: Number.isFinite(state.periodSeconds) ? `${state.periodSeconds.toFixed(0)} s` : "steady or falling" },
      ];
    },
    assumptions: "Point kinetics with one delayed-neutron group (β = 0.0065, λ = 0.08 s⁻¹, generation time 0.1 ms), rod worth in proportion to insertion, no temperature feedback or poisons, and the reactor clock running twice as fast as real time. A teaching model of reactor control only.",
  },
};
