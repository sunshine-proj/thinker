import { POINTER_DOWN, POINTER_UP, type ArcadeInput } from "../../../game-engine/arcade/arcadeTypes";
import { calculateDeviation, calculateMinimumDeviationIncidence, calculateRainbowAngle, calculateRefractionAngle, calculateWaterRefractiveIndex } from "../../../physics/optics";

/**
 * The raindrop levels: the three tasks of the Rainbow Creator game that Rainbow Painter took in (ROADMAP tasks 292
 * and 293). Sunlight is traced through a spherical drop; the angle, the colour and the bounces are set by dragging.
 */
export interface DropLevel {
  readonly kind: "minimum" | "colour" | "secondary";
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  /** The wanted bow angle, degrees. */
  readonly target: number;
  readonly tolerance: number;
  readonly start: DropSetting;
}

export interface DropSetting {
  /** The angle the ray hits the drop at, degrees. */
  readonly incidence: number;
  readonly wavelength: number;
  readonly reflections: number;
}

export const DROPS: readonly DropLevel[] = Object.freeze([
  { kind: "minimum", id: "bright-angle", title: "The bright angle", goal: "Move the sun's ray over the raindrop. Find the angle where the light bends least (within 1.5°): there the rays bunch up into a rainbow.", target: 0, tolerance: 1.5, start: { incidence: 45, wavelength: 589, reflections: 1 } },
  { kind: "colour", id: "choose-the-colour", title: "Choose the colour", goal: "Each colour makes its own bow. Find the colour whose rainbow appears at 41.0° (± 0.2°).", target: 41, tolerance: 0.2, start: { incidence: 0, wavelength: 550, reflections: 1 } },
  { kind: "secondary", id: "double-rainbow", title: "The double rainbow", goal: "Make a bow at 51.5° (± 0.5°). One bounce inside the drop can never reach that far.", target: 51.5, tolerance: 0.5, start: { incidence: 0, wavelength: 550, reflections: 1 } },
]);

export function traceBow(level: DropLevel, setting: DropSetting) {
  const index = calculateWaterRefractiveIndex(setting.wavelength);
  const minimum = calculateMinimumDeviationIncidence(index, setting.reflections);
  const incidence = level.kind === "minimum" ? setting.incidence : minimum;
  return {
    index,
    minimum,
    incidence,
    deviation: calculateDeviation(incidence, index, setting.reflections),
    bow: calculateRainbowAngle(index, setting.reflections),
  };
}

/** What is wrong with the setting, or null when it answers the task. */
export function dropProblem(level: DropLevel, setting: DropSetting): string | null {
  const trace = traceBow(level, setting);
  if (level.kind === "minimum") {
    if (Math.abs(trace.incidence - trace.minimum) <= level.tolerance) return null;
    return `At ${trace.incidence.toFixed(1)}° the light bends ${trace.deviation.toFixed(1)}° and that still changes quickly, so the rays spread out. The smallest bend is at a ${trace.incidence < trace.minimum ? "larger" : "smaller"} angle.`;
  }
  if (Math.abs(trace.bow - level.target) <= level.tolerance) return null;
  const hint = level.kind === "secondary" && setting.reflections === 1 ? " One bounce can never reach 51°: you need a second." : "";
  return `That bow is at ${trace.bow.toFixed(2)}°, ${trace.bow < level.target ? "too small" : "too large"} for ${level.target}°.${hint}`;
}

/** The ray's path through a drop of radius 1 (y up), arriving from the left: entry, each bounce and the exit. */
export function dropPath(incidenceDegrees: number, index: number, reflections: number) {
  const incidence = (incidenceDegrees * Math.PI) / 180;
  const refraction = (calculateRefractionAngle(incidenceDegrees, index) * Math.PI) / 180;
  const rotate = (v: { x: number; y: number }, a: number) => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) });
  let point = { x: -Math.cos(incidence), y: Math.sin(incidence) };
  let direction = rotate({ x: -point.x, y: -point.y }, refraction);
  const points = [point];
  for (let hit = 0; hit <= reflections; hit += 1) {
    const chord = -2 * (point.x * direction.x + point.y * direction.y);
    point = { x: point.x + direction.x * chord, y: point.y + direction.y * chord };
    points.push(point);
    if (hit === reflections) break;
    const across = 2 * (direction.x * point.x + direction.y * point.y);
    direction = { x: direction.x - across * point.x, y: direction.y - across * point.y };
  }
  const side = Math.sign(point.x * direction.y - point.y * direction.x);
  return { points, out: rotate(point, side * incidence) };
}

// ---------- the stage ----------
export const DROP = Object.freeze({ x: 420, y: 280, r: 130 });
export const SPECTRUM = Object.freeze({ y: 440, from: 90, to: 750, minimum: 380, maximum: 750 });
export const BOUNCE_BUTTON = Object.freeze({ x: 842, y: 440, width: 130, height: 50 });
export const spectrumX = (wavelength: number) => SPECTRUM.from + ((wavelength - SPECTRUM.minimum) / (SPECTRUM.maximum - SPECTRUM.minimum)) * (SPECTRUM.to - SPECTRUM.from);
const DRAG_DEGREES_PER_PX = 0.2;

export interface DropState extends DropSetting {
  readonly drag: { readonly y: number; readonly incidence: number } | "spectrum" | null;
}

const within = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));

/** Applies the player's changes; `x` and `y` are the key steps taken this frame. */
export function adjustDrop(level: DropLevel, state: DropState, input: ArcadeInput, x: number, y: number): DropState {
  let { incidence, wavelength, reflections, drag } = state;
  const pointer = input.pointer;
  const pressed = input.pressed.has(POINTER_DOWN) ? pointer : null;
  if (level.kind === "minimum") {
    incidence += x * 0.1 + y;
    if (pressed && pressed.y < 460) drag = { y: pressed.y, incidence };
    if (pointer?.down && drag && drag !== "spectrum") incidence = drag.incidence + (drag.y - pointer.y) * DRAG_DEGREES_PER_PX;
    incidence = +within(Math.round(incidence * 10) / 10, 0, 89.9).toFixed(1);
  } else {
    wavelength += x + y * 10;
    if (level.kind === "secondary") {
      const onButton = pressed && Math.abs(pressed.x - BOUNCE_BUTTON.x) <= BOUNCE_BUTTON.width / 2 && Math.abs(pressed.y - BOUNCE_BUTTON.y) <= BOUNCE_BUTTON.height / 2;
      if (input.pressed.has("reflect") || onButton) reflections = reflections === 1 ? 2 : 1;
    }
    if (pressed && Math.abs(pressed.y - SPECTRUM.y) < 36 && pressed.x > SPECTRUM.from - 30 && pressed.x < SPECTRUM.to + 15) drag = "spectrum";
    if (pointer?.down && drag === "spectrum") wavelength = SPECTRUM.minimum + ((pointer.x - SPECTRUM.from) / (SPECTRUM.to - SPECTRUM.from)) * (SPECTRUM.maximum - SPECTRUM.minimum);
    wavelength = within(Math.round(wavelength), SPECTRUM.minimum, SPECTRUM.maximum);
  }
  if (input.pressed.has(POINTER_UP) || !pointer?.down) drag = null;
  return { incidence, wavelength, reflections, drag };
}
