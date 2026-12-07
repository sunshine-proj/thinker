import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { FRESH_WATER_DENSITY, STEEL_DENSITY } from "../../../physics/core";
import { calculateHollowSphereAverageDensity, calculateSubmergedFraction, floats } from "../../../physics/fluids";

/**
 * The floating levels of Pirate Cargo Ship, taken over from Floating Challenge (ROADMAP task 308): a floating thing
 * sinks until it pushes aside its own weight, so the part under water is ρ_thing / ρ_water
 * (src/physics/fluids/buoyancy.ts). Drag to change the thing or the water, then drop it in.
 */
export const BALL_RADIUS = 0.5;
export const EGG_DENSITY = 1060;

export interface FloatCase extends TuneCase {
  readonly kind: "block" | "ball" | "egg";
  /** The part that should be under water, 0–1, and how close counts. */
  readonly target: number;
  readonly tolerance: number;
  object(value: number): number;
  water(value: number): number;
}

const knob = (minimum: number, maximum: number, step: number) => ({
  value: { minimum, maximum, step, drag: { x: step, y: (maximum - minimum) / 300 }, keys: [["less", "more", step], ["down", "up", step * 10]] as const },
});

function floatCase(entry: Omit<FloatCase, "judge" | "explain">): FloatCase {
  return {
    ...entry,
    judge: (value) => {
      const object = entry.object(value);
      const water = entry.water(value);
      if (!floats(object, water)) return { ok: false, message: `Glug! At ${object.toFixed(0)} kg/m³ it is not lighter than the water (${water.toFixed(0)} kg/m³), so it sinks.` };
      const under = calculateSubmergedFraction(object, water);
      const ok = Math.abs(under - entry.target) <= entry.tolerance;
      return { ok, message: ok ? `It floats with ${(under * 100).toFixed(0)}% under water, right on the line.` : `It floats with ${(under * 100).toFixed(0)}% under water: ${under > entry.target ? "too low" : "too high"}.` };
    },
    explain: (value) => [
      { label: "Its average density", value: `${entry.object(value).toFixed(0)} kg/m³` },
      { label: "Water", value: `${entry.water(value).toFixed(0)} kg/m³` },
      { label: "Part under water", value: floats(entry.object(value), entry.water(value)) ? `${(100 * calculateSubmergedFraction(entry.object(value), entry.water(value))).toFixed(0)}%` : "all of it (sinks)" },
    ],
  };
}

export const FLOAT_CASES: readonly FloatCase[] = Object.freeze([
  floatCase({ id: "the-wooden-block", kind: "block", title: "The lifebuoy block", goal: "Pick the wood: drag until the block will float with 30% of it under water, then drop it in.", knobs: knob(100, 1200, 5), start: { value: 800 }, answer: 300, target: 0.3, tolerance: 0.02, text: (v) => `wood: ${v} kg/m³`, object: (v) => v, water: () => FRESH_WATER_DENSITY }),
  floatCase({ id: "the-hollow-ball", kind: "ball", title: "The steel buoy", goal: "A hollow steel ball, 1 m across. Make its wall thick or thin so that it floats half under water.", knobs: knob(1, 50, 0.5), start: { value: 30 }, answer: 10.5, target: 0.5, tolerance: 0.03, text: (v) => `wall: ${v.toFixed(1)} mm`, object: (v) => calculateHollowSphereAverageDensity(STEEL_DENSITY, BALL_RADIUS, v / 1000), water: () => FRESH_WATER_DENSITY }),
  floatCase({ id: "the-egg", kind: "egg", title: "The floating egg", goal: "An egg sinks in fresh water. Stir in salt until it floats with 90% under water.", knobs: knob(1000, 1300, 2), start: { value: 1000 }, answer: 1178, target: 0.9, tolerance: 0.01, text: (v) => `salt water: ${v} kg/m³`, object: () => EGG_DENSITY, water: (v) => v }),
]);
