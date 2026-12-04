import type { ArcadeAction } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";
import { axis, draggedTo } from "./pointer";

/**
 * Steer: guide a moving thing through a course by holding. The mechanic gives the direction and strength the player
 * asks for and judges gates and hazards; the game turns that request into forces with a model from `src/physics`.
 */
export const STEER_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "steer-left", label: "Left", keys: ["ArrowLeft", "a"], hold: true, touchButton: true },
  { id: "steer-right", label: "Right", keys: ["ArrowRight", "d"], hold: true, touchButton: true },
  { id: "steer-up", label: "Up", keys: ["ArrowUp", "w"], hold: true, touchButton: true },
  { id: "steer-down", label: "Down", keys: ["ArrowDown", "s"], hold: true, touchButton: true },
]);

export interface Steering {
  /** Components with a combined length of at most 1. */
  readonly x: number;
  readonly y: number;
}

export const NO_STEERING: Steering = Object.freeze({ x: 0, y: 0 });

/**
 * What the player asks for: the held keys, or else towards the finger from the craft, at full strength from `reach`
 * metres away.
 */
export function readSteering(input: Input3D, craft: PlanPoint, reach: number): Steering {
  let x = axis(input, "steer-left", "steer-right");
  let y = axis(input, "steer-down", "steer-up");
  if (x === 0 && y === 0) {
    const finger = draggedTo(input);
    if (!finger) return NO_STEERING;
    x = (finger.x - craft.x) / reach;
    y = (finger.y - craft.y) / reach;
  }
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

export interface Disc extends PlanPoint {
  readonly radius: number;
}

export interface Course {
  /** Flown through in this order. */
  readonly gates: readonly Disc[];
  readonly hazards: readonly Disc[];
  /** Fuel in seconds of full thrust; absent when it cannot run out. */
  readonly fuelSeconds?: number;
}

export interface CourseRun {
  readonly passed: number;
  readonly crashed: boolean;
  readonly finished: boolean;
  /** Fraction of the fuel left, 0–1. */
  readonly fuel: number;
}

export const startCourse = (): CourseRun => ({ passed: 0, crashed: false, finished: false, fuel: 1 });

/** True when the straight move from `from` to `to` comes within the disc, so a fast craft cannot jump through it. */
export function crosses(from: PlanPoint, to: PlanPoint, disc: Disc, margin = 0): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((disc.x - from.x) * dx + (disc.y - from.y) * dy) / lengthSquared));
  return Math.hypot(from.x + dx * along - disc.x, from.y + dy * along - disc.y) <= disc.radius + margin;
}

/** The steering the craft really gets: none once the fuel is gone. */
export const poweredSteering = (run: CourseRun, steering: Steering): Steering => (run.fuel > 0 ? steering : NO_STEERING);

/** Judges one step of movement. A finished or crashed run no longer changes. */
export function stepCourse(run: CourseRun, course: Course, from: PlanPoint, to: PlanPoint, steering: Steering, dt: number, craftRadius = 0): CourseRun {
  if (run.crashed || run.finished) return run;
  const burnt = course.fuelSeconds ? (Math.hypot(steering.x, steering.y) * dt) / course.fuelSeconds : 0;
  const fuel = Math.max(0, run.fuel - burnt);
  if (course.hazards.some((hazard) => crosses(from, to, hazard, craftRadius))) return { ...run, fuel, crashed: true };
  const gate = course.gates[run.passed];
  const passed = gate && crosses(from, to, gate) ? run.passed + 1 : run.passed;
  return { passed, fuel, crashed: false, finished: passed === course.gates.length };
}
