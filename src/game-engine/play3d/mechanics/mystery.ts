import { clamp } from "../../../physics/core";
import type { ArcadeAction } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";
import { axis, cycle, distance, pressedAt } from "./pointer";

/**
 * Mystery: something is hidden, a limited number of measurements may be taken, then the player names the answer.
 * What a measurement reads comes from the game, which computes it with a model from `src/physics`.
 */
export interface Suspect {
  readonly id: string;
  readonly label: string;
}

export interface Reading {
  /** SI value. */
  readonly value: number;
  /** The reading in words, with its unit. */
  readonly text: string;
}

export interface MysterySpec {
  /** The rectangle the probe may visit. */
  readonly area: { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number };
  readonly suspects: readonly Suspect[];
  readonly answer: string;
  readonly probes: number;
  /** Keyboard probe speed, m/s. */
  readonly probeSpeed: number;
  measure(at: PlanPoint): Reading;
}

export interface Clue extends PlanPoint {
  readonly reading: Reading;
}

export interface Mystery {
  readonly probe: PlanPoint;
  readonly clues: readonly Clue[];
  readonly suspect: number;
  readonly accused: string | null;
}

export const MYSTERY_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "probe-left", label: "Probe left", keys: ["ArrowLeft", "a"], hold: true },
  { id: "probe-right", label: "Probe right", keys: ["ArrowRight", "d"], hold: true },
  { id: "probe-up", label: "Probe up", keys: ["ArrowUp", "w"], hold: true },
  { id: "probe-down", label: "Probe down", keys: ["ArrowDown", "s"], hold: true },
  { id: "measure", label: "Measure", keys: [" "], touchButton: true },
  { id: "suspect-previous", label: "Answer back", keys: ["b"] },
  { id: "suspect-next", label: "Next answer", keys: ["n"], touchButton: true },
  { id: "accuse", label: "It's this one!", keys: ["Enter"], touchButton: true },
]);

export function startMystery(spec: MysterySpec): Mystery {
  const { minX, maxX, minY, maxY } = spec.area;
  return { probe: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, clues: [], suspect: 0, accused: null };
}

const inArea = (spec: MysterySpec, at: PlanPoint) => at.x >= spec.area.minX && at.x <= spec.area.maxX && at.y >= spec.area.minY && at.y <= spec.area.maxY;

export const claimsProbe = (spec: MysterySpec, ground: PlanPoint): boolean => inArea(spec, ground);

export function mysteryStatus(spec: MysterySpec, mystery: Mystery): "playing" | "won" | "lost" {
  if (mystery.accused === null) return "playing";
  return mystery.accused === spec.answer ? "won" : "lost";
}

/** Fewer measurements earn more stars. */
export function mysteryStars(spec: MysterySpec, mystery: Mystery): 1 | 2 | 3 {
  const share = mystery.clues.length / spec.probes;
  return share <= 0.5 ? 3 : share <= 0.75 ? 2 : 1;
}

/** One step: move the probe with the arrows and measure, or tap a spot; then pick an answer and accuse. */
export function stepMystery(spec: MysterySpec, mystery: Mystery, input: Input3D, dt: number): Mystery {
  if (mystery.accused !== null) return mystery;
  const press = pressedAt(input);
  const tapped = press && inArea(spec, press) ? press : null;
  const probe = tapped ?? {
    x: clamp(mystery.probe.x + axis(input, "probe-left", "probe-right") * spec.probeSpeed * dt, spec.area.minX, spec.area.maxX),
    y: clamp(mystery.probe.y + axis(input, "probe-down", "probe-up") * spec.probeSpeed * dt, spec.area.minY, spec.area.maxY),
  };
  const wanted = tapped !== null || input.pressed.has("measure");
  // Measuring the same spot again tells nothing new and costs nothing.
  const fresh = !mystery.clues.some((clue) => distance(clue, probe) < 1e-3);
  const clues = wanted && fresh && mystery.clues.length < spec.probes ? [...mystery.clues, { ...probe, reading: spec.measure(probe) }] : mystery.clues;
  const suspect = cycle(mystery.suspect, spec.suspects.length, input, "suspect-previous", "suspect-next");
  return { probe, clues, suspect, accused: input.pressed.has("accuse") ? spec.suspects[suspect]!.id : null };
}
