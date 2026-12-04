import { Vector2 } from "../../../physics/core";
import { traceRay, type OpticalElement, type TargetDisc, type TraceResult } from "../../../physics/optics/rayTracer";
import type { ArcadeAction } from "../../arcade/arcadeTypes";
import type { Input3D, PlanPoint } from "../types";
import { axis, cycle, draggedTo, nearest, pressedAt } from "./pointer";

/**
 * Light path: turn mirrors so that a beam reaches its target. Rays are traced by `src/physics/optics/rayTracer.ts`.
 * A beam may carry several colours, each seeing its own refractive index in the glass blocks, so prisms can spread them.
 */
export interface TurningMirror extends PlanPoint {
  readonly length: number;
  /** Angle of the mirror's face at the start, radians from +x. */
  readonly angle: number;
}

export interface BeamColour {
  readonly id: string;
  readonly colour: string;
  /** Added to every glass block's refractive index for this colour. */
  readonly indexShift: number;
}

export interface LightSpec {
  readonly width: number;
  readonly height: number;
  readonly source: PlanPoint & { readonly direction: number };
  readonly mirrors: readonly TurningMirror[];
  /** Fixed mirrors and glass blocks of the level. */
  readonly fixed: readonly OpticalElement[];
  readonly target: PlanPoint & { readonly radius: number };
  readonly colours: readonly BeamColour[];
}

export interface Mirrors {
  readonly angles: readonly number[];
  readonly selected: number;
  /** The mirror being dragged, or -1. */
  readonly held: number;
}

export const LIGHT_ACTIONS: readonly ArcadeAction[] = Object.freeze([
  { id: "mirror-previous", label: "Mirror back", keys: ["ArrowDown", "s"] },
  { id: "mirror-next", label: "Next mirror", keys: ["ArrowUp", "w"], touchButton: true },
  { id: "turn-left", label: "Turn left", keys: ["ArrowLeft", "a"], hold: true, touchButton: true },
  { id: "turn-right", label: "Turn right", keys: ["ArrowRight", "d"], hold: true, touchButton: true },
]);

/** Keyboard turning speed, radians per second. */
export const TURN_RATE = 0.7;

/** A mirror looks the same turned by half a turn. */
const halfTurn = (angle: number) => ((angle % Math.PI) + Math.PI) % Math.PI;

export const createMirrors = (spec: LightSpec): Mirrors => ({ angles: spec.mirrors.map((mirror) => halfTurn(mirror.angle)), selected: 0, held: -1 });

export const claimsMirror = (spec: LightSpec, ground: PlanPoint): boolean => spec.mirrors.some((mirror) => Math.hypot(mirror.x - ground.x, mirror.y - ground.y) <= mirror.length);

/** One step: keys turn the chosen mirror; dragging from a mirror points its face at the finger. */
export function stepMirrors(spec: LightSpec, mirrors: Mirrors, input: Input3D, dt: number): Mirrors {
  let selected = cycle(mirrors.selected, spec.mirrors.length, input, "mirror-previous", "mirror-next");
  const press = pressedAt(input);
  let held = mirrors.held;
  if (press) {
    held = nearest(spec.mirrors, press, Math.max(...spec.mirrors.map((mirror) => mirror.length)));
    if (held >= 0) selected = held;
  }
  const finger = draggedTo(input);
  if (!input.pointer?.down) held = -1;
  const angles = mirrors.angles.map((angle, index) => {
    const mirror = spec.mirrors[index]!;
    if (finger && index === held && Math.hypot(finger.x - mirror.x, finger.y - mirror.y) > mirror.length / 4) return halfTurn(Math.atan2(finger.y - mirror.y, finger.x - mirror.x));
    return index === selected ? halfTurn(angle + axis(input, "turn-right", "turn-left") * TURN_RATE * dt) : angle;
  });
  return { angles, selected, held };
}

export function mirrorEnds(mirror: TurningMirror, angle: number): readonly [Vector2, Vector2] {
  const centre = new Vector2(mirror.x, mirror.y);
  const half = new Vector2(Math.cos(angle), Math.sin(angle)).scale(mirror.length / 2);
  return [centre.subtract(half), centre.add(half)];
}

export interface Beam {
  readonly colour: BeamColour;
  readonly trace: TraceResult;
}

export function traceBeams(spec: LightSpec, mirrors: Mirrors): Beam[] {
  const turned: OpticalElement[] = spec.mirrors.map((mirror, index) => {
    const [start, end] = mirrorEnds(mirror, mirrors.angles[index]!);
    return { kind: "mirror", start, end };
  });
  const target: TargetDisc = { center: new Vector2(spec.target.x, spec.target.y), radius: spec.target.radius };
  const direction = new Vector2(Math.cos(spec.source.direction), Math.sin(spec.source.direction));
  return spec.colours.map((colour) => {
    const fixed = spec.fixed.map((element) => (element.kind === "block" ? { ...element, refractiveIndex: element.refractiveIndex + colour.indexShift } : element));
    return { colour, trace: traceRay({ width: spec.width, height: spec.height, elements: [...turned, ...fixed], target }, new Vector2(spec.source.x, spec.source.y), direction) };
  });
}

/** True when every colour of the beam reaches the target. */
export const lit = (beams: readonly Beam[]): boolean => beams.length > 0 && beams.every((beam) => beam.trace.hitTarget);
