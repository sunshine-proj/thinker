import type { CameraFocus, Framing } from "./types";

/**
 * The shared camera (ROADMAP task 225): where to put the camera for each kind of shot, and how to move there
 * smoothly. Pure vector maths, so it is tested without a renderer. World axes: y up; plan (x, y) → world (x, z).
 */
export interface Point3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface CameraPose {
  readonly position: Point3;
  readonly target: Point3;
}

export type CameraMode = "aim" | "follow" | "overview" | "replay" | "celebrate";

/** What the player has turned and zoomed, on top of the shot. */
export interface Orbit {
  readonly yaw: number;
  readonly pitch: number;
  /** Distance multiplier: below 1 is closer. */
  readonly zoom: number;
}

export const NO_ORBIT: Orbit = Object.freeze({ yaw: 0, pitch: 0, zoom: 1 });
export const MIN_ZOOM = 0.55;
export const MAX_ZOOM = 2.2;
export const MIN_PITCH = -0.45;
export const MAX_PITCH = 0.7;
/** Vertical field of view of the game camera, degrees. */
export const FIELD_OF_VIEW = 45;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function turnOrbit(orbit: Orbit, yaw: number, pitch: number, zoom = 1): Orbit {
  return { yaw: orbit.yaw + yaw, pitch: clamp(orbit.pitch + pitch, MIN_PITCH, MAX_PITCH), zoom: clamp(orbit.zoom * zoom, MIN_ZOOM, MAX_ZOOM) };
}

function around(target: Point3, heading: number, pitch: number, distance: number): CameraPose {
  const flat = Math.cos(pitch) * distance;
  return { target, position: { x: target.x - Math.cos(heading) * flat, y: target.y + Math.sin(pitch) * distance, z: target.z - Math.sin(heading) * flat } };
}

/**
 * The pose a shot asks for. `aspect` is width / height: on a tall screen the camera backs off so the same width of
 * ground stays in view. `time` (s) only moves the replay and celebration shots.
 */
export function cameraShot(mode: CameraMode, focus: CameraFocus, framing: Framing, orbit: Orbit, aspect: number, time = 0): CameraPose {
  // A flat stage is only ever seen whole and from the front: no following, replay or celebration turns.
  if (framing.fit) {
    const stage = { x: framing.center.x, y: framing.center.height, z: framing.center.y };
    const distance = (Math.max(framing.fit.halfHeight, framing.fit.halfWidth / Math.max(0.1, aspect)) * orbit.zoom) / Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    return around(stage, (framing.heading ?? -Math.PI / 2) + orbit.yaw, clamp((framing.pitch ?? 0.1) + orbit.pitch, 0.02, 1.45), distance);
  }
  const narrow = aspect < 1.3 ? clamp(1.3 / Math.max(0.3, aspect), 1, 2.4) : 1;
  const subject = { x: focus.target.x, y: focus.target.height, z: focus.target.y };
  if (mode === "overview") {
    const center = { x: framing.center.x, y: framing.center.height, z: framing.center.y };
    // Look along the course's short side on wide screens and along its long side on tall ones, unless the scene
    // has one side it must be seen from.
    const heading = (framing.heading ?? (aspect >= 1 ? Math.PI / -2 : 0)) + orbit.yaw;
    const half = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    const fit = framing.radius / half;
    const pitch = framing.pitch === undefined ? clamp(1.05 + orbit.pitch, 0.5, 1.45) : clamp(framing.pitch + orbit.pitch, 0.02, 1.45);
    const stretch = framing.heading === undefined ? Math.max(1, 1 / aspect) : narrow;
    return around(center, heading, pitch, fit * stretch * 0.95 * orbit.zoom);
  }
  const range = focus.range ?? 1;
  if (mode === "replay") return around(subject, focus.heading + (focus.pitch === undefined ? 1.9 + time * 0.25 : Math.sin(time * 0.4) * 0.3), focus.pitch ?? 0.35, 1.8 * narrow * range);
  if (mode === "celebrate") return around(subject, focus.heading + (focus.pitch === undefined ? time * 0.5 : Math.sin(time * 0.5) * 0.4), focus.pitch ?? 0.45, 2.2 * narrow * range);
  // Aiming looks a little ahead of the ball; following stays on it from further back.
  const lead = (mode === "aim" ? 0.45 : 0.25) * range * (focus.pitch === undefined ? 1 : 0);
  const target = { x: subject.x + Math.cos(focus.heading + orbit.yaw) * lead, y: subject.y, z: subject.z + Math.sin(focus.heading + orbit.yaw) * lead };
  const base = focus.pitch ?? (mode === "aim" ? 0.72 : 0.85);
  return around(target, focus.heading + orbit.yaw, clamp(base + orbit.pitch, focus.pitch === undefined ? 0.25 : 0.02, 1.4), (mode === "aim" ? 2.9 : 3.3) * range * narrow * orbit.zoom);
}

/** Moves a pose towards another with exponential damping; `snap` jumps there (reduced motion, new level). */
export function approachPose(current: CameraPose, goal: CameraPose, dt: number, snap: boolean, rate = 5): CameraPose {
  if (snap) return goal;
  const t = 1 - Math.exp(-rate * Math.max(0, dt));
  const mix = (a: Point3, b: Point3): Point3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
  return { position: mix(current.position, goal.position), target: mix(current.target, goal.target) };
}

/** Left–right position and loudness of a sound at a ground point, as the camera hears it. */
export function placeSound(pose: CameraPose, at: { readonly x: number; readonly y: number }): { readonly pan: number; readonly gain: number } {
  const forward = { x: pose.target.x - pose.position.x, z: pose.target.z - pose.position.z };
  const length = Math.hypot(forward.x, forward.z) || 1;
  const offset = { x: at.x - pose.position.x, z: at.y - pose.position.z };
  const distance = Math.hypot(offset.x, pose.position.y, offset.z) || 1;
  const right = { x: -forward.z / length, z: forward.x / length };
  return { pan: clamp((offset.x * right.x + offset.z * right.z) / distance, -1, 1) * 0.8, gain: clamp(3 / distance, 0.25, 1) };
}
