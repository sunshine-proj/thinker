import type { ArcadeAction } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";
import { cycle, nearest, pressedAt } from "./pointer";

/**
 * Build, then test: put parts from a limited stock into the slots of a structure, then try it. The mechanic keeps what
 * is where; whether the structure works is decided by the game with a model from `src/physics`.
 */
export interface Part {
  readonly id: string;
  readonly label: string;
  /** How many may be used at once. */
  readonly stock: number;
  readonly colour: string;
}

export interface BuildSpec {
  readonly slots: readonly PlanPoint[];
  readonly parts: readonly Part[];
  /** A tap this close to a slot picks it (m). */
  readonly reach: number;
}

export interface Build {
  /** Part id in each slot, or null. */
  readonly placed: readonly (string | null)[];
  readonly slot: number;
  readonly part: number;
}

export type BuildEvent = "placed" | "removed" | "refused" | "test";

export const BUILD_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "slot-previous", label: "Slot back", keys: ["ArrowLeft", "a"] },
  { id: "slot-next", label: "Slot on", keys: ["ArrowRight", "d"] },
  { id: "part-previous", label: "Part back", keys: ["ArrowDown", "s"] },
  { id: "part-next", label: "Next part", keys: ["ArrowUp", "w"], touchButton: true },
  { id: "place", label: "Place or remove", keys: [" "], touchButton: true },
  { id: "test", label: "Test it!", keys: ["Enter"], touchButton: true },
]);

export function createBuild(spec: BuildSpec, fixed: Readonly<Record<number, string>> = {}): Build {
  return { placed: spec.slots.map((_, index) => fixed[index] ?? null), slot: 0, part: 0 };
}

export function remaining(spec: BuildSpec, build: Build, partId: string): number {
  const stock = spec.parts.find((part) => part.id === partId)?.stock ?? 0;
  return stock - build.placed.filter((id) => id === partId).length;
}

/** Puts the chosen part in a slot, or takes it out if it is already there. Another part there is swapped. */
export function toggleSlot(spec: BuildSpec, build: Build, slot: number): { readonly build: Build; readonly event: BuildEvent } {
  const part = spec.parts[build.part]!;
  const empty = build.placed[slot] === part.id;
  if (!empty && remaining(spec, build, part.id) <= 0) return { build: { ...build, slot }, event: "refused" };
  const placed = build.placed.map((id, index) => (index === slot ? (empty ? null : part.id) : id));
  return { build: { ...build, slot, placed }, event: empty ? "removed" : "placed" };
}

/** One step of building. Slots listed in `locked` are part of the level and cannot be changed. */
export function stepBuild(spec: BuildSpec, build: Build, input: Input3D, locked: ReadonlySet<number> = new Set()): { readonly build: Build; readonly event: BuildEvent | null } {
  const chosen: Build = {
    ...build,
    slot: cycle(build.slot, spec.slots.length, input, "slot-previous", "slot-next"),
    part: cycle(build.part, spec.parts.length, input, "part-previous", "part-next"),
  };
  const at = pressedAt(input);
  const tapped = at ? nearest(spec.slots, at, spec.reach) : -1;
  const slot = tapped >= 0 ? tapped : input.pressed.has("place") ? chosen.slot : -1;
  if (slot >= 0) return locked.has(slot) ? { build: { ...chosen, slot }, event: "refused" } : toggleSlot(spec, chosen, slot);
  return { build: chosen, event: input.pressed.has("test") ? "test" : null };
}
