import type { ArcadeAction } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";
import { cycle, draggedTo, nearest, pressedAt, released } from "./pointer";

/**
 * Sorting: things arrive one at a time and go into the bin where they belong. Which bin that is comes from the game,
 * which should work it out from a model in `src/physics` where there is one.
 */
export interface SortItem {
  readonly id: string;
  /** What can be seen of it, in words. */
  readonly label: string;
  readonly bin: string;
}

export interface Bin extends PlanPoint {
  readonly id: string;
  readonly label: string;
  readonly colour: string;
}

export interface SortSpec {
  /** Where the next item waits. */
  readonly start: PlanPoint;
  readonly items: readonly SortItem[];
  readonly bins: readonly Bin[];
  /** How close to a bin or to the waiting item a press or release must be (m). */
  readonly reach: number;
  /** The sort is lost with one mistake more than this. */
  readonly allowedMistakes: number;
}

export interface Sort {
  /** Items dealt with. */
  readonly done: number;
  readonly mistakes: number;
  readonly bin: number;
  /** Where the dragged item is, or null while it waits. */
  readonly carried: PlanPoint | null;
  /** The last answer, for feedback. */
  readonly last: { readonly item: SortItem; readonly chosen: string; readonly correct: boolean } | null;
}

export const SORT_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "bin-previous", label: "Bin left", keys: ["ArrowLeft", "a"], touchButton: true },
  { id: "bin-next", label: "Bin right", keys: ["ArrowRight", "d"], touchButton: true },
  { id: "drop", label: "Drop in", keys: [" ", "Enter"], touchButton: true },
]);

export const startSort = (): Sort => ({ done: 0, mistakes: 0, bin: 0, carried: null, last: null });

export const currentItem = (spec: SortSpec, sort: Sort): SortItem | null => (sortStatus(spec, sort) === "playing" ? spec.items[sort.done]! : null);

export function sortStatus(spec: SortSpec, sort: Sort): "playing" | "won" | "lost" {
  if (sort.mistakes > spec.allowedMistakes) return "lost";
  return sort.done >= spec.items.length ? "won" : "playing";
}

export const sortStars = (sort: Sort): 1 | 2 | 3 => (sort.mistakes === 0 ? 3 : sort.mistakes === 1 ? 2 : 1);

/** One step: drag the item to a bin, tap a bin, or choose one with the arrows and drop. */
export function stepSort(spec: SortSpec, sort: Sort, input: Input3D): Sort {
  const item = currentItem(spec, sort);
  if (!item) return sort;
  let bin = cycle(sort.bin, spec.bins.length, input, "bin-previous", "bin-next");
  let carried = sort.carried;
  let answer = -1;
  const press = pressedAt(input);
  if (press) {
    if (Math.hypot(press.x - spec.start.x, press.y - spec.start.y) <= spec.reach) carried = press;
    else answer = nearest(spec.bins, press, spec.reach);
  }
  if (carried) {
    carried = draggedTo(input) ?? carried;
    const over = nearest(spec.bins, carried, spec.reach);
    if (over >= 0) bin = over;
    if (released(input)) {
      // A cancelled press has no ground point: the item goes back.
      if (input.pointer?.ground) answer = nearest(spec.bins, input.pointer.ground, spec.reach);
      carried = null;
    }
  }
  if (input.pressed.has("drop")) answer = bin;
  if (answer < 0) return { ...sort, bin, carried };
  const chosen = spec.bins[answer]!.id;
  const correct = chosen === item.bin;
  return { done: sort.done + 1, mistakes: sort.mistakes + (correct ? 0 : 1), bin: answer, carried: null, last: { item, chosen, correct } };
}
