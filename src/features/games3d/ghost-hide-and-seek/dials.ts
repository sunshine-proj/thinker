import type { ArcadeInput, ArcadeScienceItem } from "../../../game-engine/arcade/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning, type Values } from "../../../game-engine/play3d/stageTune";
import { calculateInterferometerProbability, calculatePolarizerChainTransmission, calculateProbabilityZero } from "../../../physics/quantum";

/**
 * The dial levels of Ghost Hide-and-Seek, taken over from Quantum Puzzle (ROADMAP task 304): turn one thing to give
 * the ghost the asked-for chance. The chances are exact (src/physics/quantum/qubit.ts). Drag across to turn it.
 */
export const DIAL_TRIES = 4;

export interface DialCase {
  readonly id: "one-in-four" | "the-interferometer" | "the-third-polarizer";
  readonly title: string;
  readonly goal: string;
  /** What is turned, and what its two outcomes are. */
  readonly name: string;
  readonly outcomes: readonly [string, string];
  readonly target: number;
  readonly tolerance: number;
  readonly knobs: Knobs<"angle">;
  readonly start: Values<"angle">;
}

const knob = (maximum: number): Knobs<"angle"> => ({ angle: { minimum: 0, maximum, step: 1, drag: { x: 0.5, y: 0.1 }, keys: [["previous", "next", 1], ["less", "cycle", 10]] } });

export const DIALS: readonly DialCase[] = Object.freeze<DialCase[]>([
  { id: "one-in-four", title: "One in four", goal: "The ghost is in two rooms at once. Drag across to tilt it so that, when you look, it is in the left room one time in four (within 1%).", name: "Tilt", outcomes: ["Left room", "Right room"], target: 0.25, tolerance: 0.01, knobs: knob(180), start: { angle: 90 } },
  { id: "the-interferometer", title: "Two ways home", goal: "The ghost flies both ways round and meets itself. Drag across to delay one way until it leaves by door A three times in four (within 2%).", name: "Delay", outcomes: ["Door A", "Door B"], target: 0.75, tolerance: 0.02, knobs: knob(360), start: { angle: 0 } },
  { id: "the-third-polarizer", title: "The third window", goal: "Ghost light meets a window turned 90° to it: nothing gets through. Slip a third window between and drag it until 18.75% gets through (within 1%).", name: "Middle window", outcomes: ["Through", "Stopped"], target: 0.1875, tolerance: 0.01, knobs: knob(90), start: { angle: 10 } },
]);

/** Chance of the first outcome with the dial at this angle, degrees. */
export function chanceOf(entry: DialCase, angle: number): number {
  const radians = (angle * Math.PI) / 180;
  if (entry.id === "one-in-four") return calculateProbabilityZero(radians);
  if (entry.id === "the-interferometer") return calculateInterferometerProbability(radians);
  return calculatePolarizerChainTransmission(0, [radians, Math.PI / 2]);
}

export function judgeDial(entry: DialCase, angle: number): { readonly ok: boolean; readonly chance: number; readonly message: string } {
  const chance = chanceOf(entry, angle);
  const ok = Math.abs(chance - entry.target) <= entry.tolerance;
  const text = `${entry.outcomes[0]} ${(chance * 100).toFixed(1)}%`;
  return { ok, chance, message: ok ? `${text}: just what was asked for, at ${angle}°.` : `At ${angle}°: ${text}, ${chance > entry.target ? "too often" : "not often enough"}.` };
}

export interface DialState {
  readonly tune: Tuning<"angle">;
  readonly tries: number;
  readonly judged: (ReturnType<typeof judgeDial> & { readonly angle: number }) | null;
}

export const createDial = (entry: DialCase): DialState => ({ tune: createTuning(entry.start), tries: 0, judged: null });

export function stepDial(entry: DialCase, state: DialState, input: ArcadeInput, dt: number): { readonly dial: DialState; readonly released: boolean } {
  if (state.judged?.ok || state.tries >= DIAL_TRIES) return { dial: state, released: false };
  const tune = stepTuning(entry.knobs, state.tune, input, dt);
  if (!input.pressed.has("release")) return { dial: { ...state, tune }, released: false };
  const angle = tune.values.angle;
  return { dial: { tune, tries: state.tries + 1, judged: { ...judgeDial(entry, angle), angle } }, released: true };
}

export function explainDial(entry: DialCase, state: DialState): ArcadeScienceItem[] {
  const rule = entry.id === "one-in-four" ? "chance = cos²(tilt / 2)" : entry.id === "the-interferometer" ? "chance = cos²(delay / 2)" : "through = cos²θ × cos²(90° − θ)";
  return [
    { label: entry.name, value: `${state.tune.values.angle}°` },
    { label: "Rule", value: rule },
    { label: "Wanted", value: `${entry.outcomes[0]} ${entry.target * 100}%` },
  ];
}
