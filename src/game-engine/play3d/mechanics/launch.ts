import { clamp } from "../../../physics/core";
import type { ArcadeAction } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";
import { axis, distance, draggedTo, released } from "./pointer";

/**
 * Launch: pull back from the launcher and let go, like a sling. The same aim works from the keyboard. The mechanic only
 * turns input into a launch velocity; the flight itself is stepped by the game with a model from `src/physics`.
 */
export interface LaunchSpec {
  readonly origin: PlanPoint;
  /** Direction of the throw, radians anticlockwise from +x. */
  readonly angle: { readonly min: number; readonly max: number; readonly start: number; readonly perSecond: number };
  /** Launch speed, m/s. */
  readonly speed: { readonly min: number; readonly max: number; readonly start: number; readonly perSecond: number };
  /** A press this close to the launcher starts a pull (m). */
  readonly grab: number;
  /** Pull length that gives full speed (m). A pull shorter than a tenth of it is taken as changing one's mind. */
  readonly fullPull: number;
}

export interface Aim {
  readonly angle: number;
  readonly speed: number;
  /** How far the pointer is pulling now, m; 0 when it is not. */
  readonly pull: number;
}

export interface Velocity {
  readonly vx: number;
  readonly vy: number;
}

export const LAUNCH_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "angle-up", label: "Aim up", keys: ["ArrowUp", "w"], hold: true, touchButton: true },
  { id: "angle-down", label: "Aim down", keys: ["ArrowDown", "s"], hold: true, touchButton: true },
  { id: "power-down", label: "Softer", keys: ["ArrowLeft", "a"], hold: true, touchButton: true },
  { id: "power-up", label: "Harder", keys: ["ArrowRight", "d"], hold: true, touchButton: true },
  { id: "launch", label: "Launch!", keys: [" ", "Enter"], touchButton: true },
]);

export const createAim = (spec: LaunchSpec): Aim => ({ angle: spec.angle.start, speed: spec.speed.start, pull: 0 });

export const claimsLaunch = (spec: LaunchSpec, ground: PlanPoint): boolean => distance(spec.origin, ground) <= spec.grab;

export const launchVelocity = (aim: Aim): Velocity => ({ vx: aim.speed * Math.cos(aim.angle), vy: aim.speed * Math.sin(aim.angle) });

/** One step of aiming. `fired` is set on the step the player lets go or presses launch. */
export function stepAim(aim: Aim, spec: LaunchSpec, input: Input3D, dt: number): { readonly aim: Aim; readonly fired: Velocity | null } {
  let angle = aim.angle + axis(input, "angle-down", "angle-up") * spec.angle.perSecond * dt;
  let speed = aim.speed + axis(input, "power-down", "power-up") * spec.speed.perSecond * dt;
  let pull = aim.pull;
  const pointer = draggedTo(input);
  if (pointer) {
    pull = distance(spec.origin, pointer);
    if (pull >= spec.fullPull / 10) {
      // The throw goes the opposite way to the pull.
      angle = Math.atan2(spec.origin.y - pointer.y, spec.origin.x - pointer.x);
      speed = spec.speed.min + Math.min(1, pull / spec.fullPull) * (spec.speed.max - spec.speed.min);
    }
  }
  const next: Aim = { angle: clamp(angle, spec.angle.min, spec.angle.max), speed: clamp(speed, spec.speed.min, spec.speed.max), pull };
  const letGo = released(input);
  // A cancelled press has no ground point, so nothing is launched.
  const slung = letGo && next.pull >= spec.fullPull / 10 && input.pointer?.ground != null;
  const fired = slung || input.pressed.has("launch") ? launchVelocity(next) : null;
  return { aim: letGo || fired ? { ...next, pull: 0 } : next, fired };
}

/**
 * The first part of the path the game's own flight model gives, for the aim line. `share` (0–1) shortens it as levels
 * get harder; the path stops where `landed` says so.
 */
export function previewPath<Body extends PlanPoint>(
  start: Body,
  step: (body: Body, dt: number) => Body,
  options: { readonly seconds: number; readonly share: number; readonly dt?: number; readonly landed?: (body: Body) => boolean },
): readonly PlanPoint[] {
  const dt = options.dt ?? 1 / 60;
  const steps = Math.floor((options.seconds * clamp(options.share, 0, 1)) / dt);
  const path: PlanPoint[] = [];
  let body = start;
  for (let i = 0; i < steps; i += 1) {
    body = step(body, dt);
    if (options.landed?.(body)) break;
    if (i % 4 === 3) path.push({ x: body.x, y: body.y });
  }
  return path;
}
