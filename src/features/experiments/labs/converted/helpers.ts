import type { LabChoiceControl, LabNumberControl } from "../labTypes";

export const num = (key: string, label: string, unit: string, minimum: number, maximum: number, step: number, initial: number, extra: Partial<LabNumberControl> = {}): LabNumberControl => ({ kind: "number", key, label, unit, minimum, maximum, step, initial, ...extra });

export const choice = (key: string, label: string, options: readonly (readonly [string, string])[]): LabChoiceControl => ({ kind: "choice", key, label, options: options.map(([value, text]) => ({ value, label: text })), initial: options[0]![0] });

/** `count` points of y = f(x) from `from` to `to`. */
export const sample = (from: number, to: number, f: (x: number) => number, count = 80): { x: number; y: number }[] =>
  Array.from({ length: count }, (_, i) => {
    const x = from + ((to - from) * i) / (count - 1);
    return { x, y: f(x) };
  });

/** A vertical dashed line marking the learner's setting. */
export const marker = (x: number, top: number, label = "Your setting") => ({ label, dashed: true, points: [{ x, y: 0 }, { x, y: top }] });

/** Measurements must be finite or "not defined". */
export const finite = (value: number): number | null => (Number.isFinite(value) ? value : null);
