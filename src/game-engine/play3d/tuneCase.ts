import type { ArcadeInput, ArcadeScienceItem } from "../arcade/arcadeTypes";
import type { SoundEffect } from "../../services/audio/arcadeAudio";
import { createTuning, stepTuning, type Knobs, type Tuning, type Values } from "./stageTune";

/**
 * A level where one thing is set by dragging (or with the arrow keys) and then tried, a few times at most. Used for
 * the levels that merged calculation games bring into a 3D game (ROADMAP tasks 308, 309): nothing is shown as right
 * or wrong until the test.
 */
export const CASE_TRIES = 4;

export interface TuneCase {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly knobs: Knobs<"value">;
  readonly start: Values<"value">;
  /** The setting that meets the goal exactly, for tests and the science view. */
  readonly answer: number;
  /** The setting in words. */
  text(value: number): string;
  judge(value: number): { readonly ok: boolean; readonly message: string };
  explain(value: number): readonly ArcadeScienceItem[];
}

export interface CaseState {
  readonly tune: Tuning<"value">;
  readonly shots: number;
  readonly judged: { readonly ok: boolean; readonly message: string; readonly value: number } | null;
  /** The test key was already down last frame. */
  readonly testing: boolean;
}

export const createCase = (entry: TuneCase): CaseState => ({ tune: createTuning(entry.start), shots: 0, judged: null, testing: false });

export function stepCase(entry: TuneCase, state: CaseState, input: ArcadeInput, dt: number, test: string): { readonly next: CaseState; readonly tested: boolean } {
  if (state.judged?.ok || state.shots >= CASE_TRIES) return { next: state, tested: false };
  const tune = stepTuning(entry.knobs, state.tune, input, dt);
  const testing = input.pressed.has(test) || input.held.has(test);
  const tested = testing && !state.testing;
  const value = tune.values.value;
  return { next: { tune, testing, shots: state.shots + (tested ? 1 : 0), judged: tested ? { ...entry.judge(value), value } : state.judged }, tested };
}

export const caseStars = (state: CaseState): 1 | 2 | 3 => (state.shots <= 1 ? 3 : state.shots <= 2 ? 2 : 1);

export function caseVerdict(entry: TuneCase, state: CaseState): { readonly status: "playing" | "won" | "lost"; readonly message: string } {
  if (state.judged?.ok) return { status: "won", message: state.judged.message };
  if (state.shots >= CASE_TRIES) return { status: "lost", message: `Out of tries. ${state.judged?.message ?? ""}`.trim() };
  return { status: "playing", message: state.judged?.message ?? entry.goal };
}

/** The next sound event in a list that keeps only the newest few. */
export function addSound(events: readonly { readonly id: number; readonly effect: SoundEffect }[], effect: SoundEffect): readonly { readonly id: number; readonly effect: SoundEffect }[] {
  return [...events, { id: (events[events.length - 1]?.id ?? 0) + 1, effect }].slice(-8);
}
