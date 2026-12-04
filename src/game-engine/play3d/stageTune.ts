import type { ArcadeInput } from "../arcade/arcadeTypes";
import { holdSteps } from "./holdSteps";
import { stageDrag, type StageGrip } from "./stageDrag";

/**
 * Setting a few values by dragging in the scene or with held keys (PRD §5.2: direct manipulation, precise enough by
 * keyboard alone). A drag counts from where it began and keeps to one axis, so each value, or each fineness of one
 * value, has its own direction.
 */
export interface Knob {
  readonly minimum: number;
  readonly maximum: number;
  /** The smallest change; values are kept on multiples of it. */
  readonly step: number;
  /** Change per stage pixel dragged: right or up is more. */
  readonly drag?: { readonly x?: number; readonly y?: number };
  /** Actions, held or pressed: [less, more, change per step]. */
  readonly keys: readonly (readonly [string, string, number])[];
}

export type Knobs<Key extends string> = Readonly<Record<Key, Knob>>;
export type Values<Key extends string> = Readonly<Record<Key, number>>;

export interface Tuning<Key extends string> {
  readonly values: Values<Key>;
  readonly grip: StageGrip<Values<Key>> | null;
  readonly holdFor: number;
}

export const createTuning = <Key extends string>(values: Values<Key>): Tuning<Key> => ({ values, grip: null, holdFor: 0 });

/** A value kept inside its knob's range and on its steps. */
export function onStep(knob: Knob, value: number): number {
  const stepped = Math.round(value / knob.step) * knob.step;
  return Number(Math.min(knob.maximum, Math.max(knob.minimum, stepped)).toFixed(6));
}

export function stepTuning<Key extends string>(knobs: Knobs<Key>, tuning: Tuning<Key>, input: ArcadeInput, dt: number): Tuning<Key> {
  const names = Object.keys(knobs) as Key[];
  const values: Record<Key, number> = { ...tuning.values };
  const held = names.flatMap((name) =>
    knobs[name].keys.map(([less, more, change]) => ({ name, change: change * ((input.held.has(more) ? 1 : 0) - (input.held.has(less) ? 1 : 0)) })),
  ).filter((entry) => entry.change !== 0);
  // An action that is not held fires once per press (and per key repeat): one step each.
  for (const name of names) {
    for (const [less, more, change] of knobs[name].keys) {
      const presses = (input.pressed.has(more) ? 1 : 0) - (input.pressed.has(less) ? 1 : 0);
      if (presses !== 0) values[name] = onStep(knobs[name], values[name] + change * presses);
    }
  }
  let holdFor = 0;
  if (held.length) {
    const steps = holdSteps(tuning.holdFor, dt, 4);
    for (const { name, change } of held) if (steps > 0) values[name] = onStep(knobs[name], values[name] + change * steps);
    holdFor = tuning.holdFor + dt;
  }
  const drag = stageDrag<Values<Key>>(tuning.grip, values, input);
  if (drag.axis) {
    for (const name of names) {
      const gain = knobs[name].drag?.[drag.axis];
      if (gain !== undefined) values[name] = onStep(knobs[name], drag.from[name] + drag.pixels * gain);
    }
  }
  return { values, grip: drag.grip, holdFor };
}
