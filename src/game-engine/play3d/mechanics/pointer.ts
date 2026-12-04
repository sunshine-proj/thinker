import { POINTER_DOWN, POINTER_UP } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";

/**
 * Shared input helpers for the 3D mechanics (ROADMAP task 277). Every mechanic is plain data and pure functions with
 * no Three.js: a game keeps the mechanic's state inside its own, steps it with the shell's input and draws it with the
 * matching rig in `three/mechanics.ts`. Points are in plan coordinates (metres); in a side-view game y is the height.
 */

/** Where a press of the game's own began since the last step, or null. */
export const pressedAt = (input: Input3D): PlanPoint | null => (input.pressed.has(POINTER_DOWN) ? (input.pointer?.ground ?? null) : null);

/** Where the pointer is while a press the game claimed is held, or null. */
export const draggedTo = (input: Input3D): PlanPoint | null => (input.pointer?.down && input.pointer.claimed ? input.pointer.ground : null);

export const released = (input: Input3D): boolean => input.pressed.has(POINTER_UP);

export const distance = (a: PlanPoint, b: PlanPoint): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Index of the nearest point within `reach`, or -1. */
export function nearest(points: readonly PlanPoint[], at: PlanPoint, reach: number): number {
  let best = -1;
  let closest = reach;
  points.forEach((point, index) => {
    const away = distance(point, at);
    if (away <= closest) {
      best = index;
      closest = away;
    }
  });
  return best;
}

/** −1, 0 or 1 from two opposite held actions. */
export const axis = (input: Input3D, negative: string, positive: string): number => Number(input.held.has(positive)) - Number(input.held.has(negative));

/** Moves a cursor through `count` items with two one-shot actions, wrapping round. */
export function cycle(index: number, count: number, input: Input3D, previous: string, next: string): number {
  const move = Number(input.pressed.has(next)) - Number(input.pressed.has(previous));
  return count > 0 ? (index + move + count) % count : 0;
}
