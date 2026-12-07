import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { ATMOSPHERIC_PRESSURE, FRESH_WATER_DENSITY, SEAWATER_DENSITY } from "../../../physics/core";
import { calculateDepthForGaugePressure, calculateForceOnSurface, calculatePressure } from "../../../physics/fluids";

/**
 * The pressure levels of Splash Fountain Park, taken over from Water Pressure (ROADMAP task 308):
 * P = P₀ + ρ g h and F = ρ g h A (src/physics/fluids/hydrostatics.ts). Drag the diver, the submarine or the tower tank
 * to a depth or height, then test it.
 */
export const DIVER_TARGET_ATM = 3;
export const DIVER_TOLERANCE_M = 0.5;
export const WINDOW_AREA = Math.PI * 0.15 ** 2;
export const WINDOW_LIMIT_N = 50_000;
export const TOWER_TARGET_PA = 300_000;
export const TOWER_TOLERANCE_M = 0.6;

export interface PressureCase extends TuneCase {
  readonly kind: "diver" | "window" | "tower";
}

/** Up and down drags and ↑ ↓ are coarse; across and ← → are fine. `sign` is −1 where dragging down means more. */
const knob = (minimum: number, maximum: number, step: number, sign: 1 | -1): TuneCase["knobs"] => ({
  value: {
    minimum,
    maximum,
    step,
    drag: { x: step, y: (sign * (maximum - minimum)) / 300 },
    keys: [["less", "more", step], sign === 1 ? ["lower", "raise", step * 20] : ["raise", "lower", step * 20]],
  },
});

const depthText = (value: number) => `${value.toFixed(1)} m`;

export const PRESSURE_CASES: readonly PressureCase[] = Object.freeze<PressureCase[]>([
  {
    id: "the-diver",
    kind: "diver",
    title: "The diver",
    goal: "Drag the diver down to where the sea presses with 3 atmospheres in all (within half a metre), then test.",
    knobs: knob(0, 60, 0.1, -1),
    start: { value: 5 },
    answer: 20.2,
    text: depthText,
    judge: (depth) => {
      const atm = calculatePressure(depth, SEAWATER_DENSITY) / ATMOSPHERIC_PRESSURE;
      const ok = Math.abs(depth - calculateDepthForGaugePressure((DIVER_TARGET_ATM - 1) * ATMOSPHERIC_PRESSURE, SEAWATER_DENSITY)) <= DIVER_TOLERANCE_M;
      return { ok, message: ok ? `${depthText(depth)}: the water adds two atmospheres to the air's one.` : `At ${depthText(depth)} the diver feels ${atm.toFixed(2)} atmospheres: ${atm > DIVER_TARGET_ATM ? "too deep" : "not deep enough"}.` };
    },
    explain: (depth) => [
      { label: "Depth", value: depthText(depth) },
      { label: "Pressure P₀ + ρgh", value: `${(calculatePressure(depth, SEAWATER_DENSITY) / 1000).toFixed(0)} kPa` },
    ],
  },
  {
    id: "the-window",
    kind: "window",
    title: "The submarine window",
    goal: "The round window (30 cm across) breaks above 50 kN. Dive as deep as it safely can (95% to 100% of that), then test.",
    knobs: knob(0, 120, 0.5, -1),
    start: { value: 10 },
    answer: 69,
    text: depthText,
    judge: (depth) => {
      const force = depth > 0 ? calculateForceOnSurface(depth, WINDOW_AREA, SEAWATER_DENSITY) : 0;
      const ok = force <= WINDOW_LIMIT_N && force >= 0.95 * WINDOW_LIMIT_N;
      const kn = (force / 1000).toFixed(1);
      return { ok, message: ok ? `${kn} kN on the window: just inside the limit.` : force > WINDOW_LIMIT_N ? `Crack! ${kn} kN is more than the window can bear.` : `Only ${kn} kN: the window is safe, but you can dive deeper.` };
    },
    explain: (depth) => [
      { label: "Depth of the window", value: depthText(depth) },
      { label: "Force ρghA", value: `${depth > 0 ? (calculateForceOnSurface(depth, WINDOW_AREA, SEAWATER_DENSITY) / 1000).toFixed(1) : 0} kN` },
    ],
  },
  {
    id: "the-water-tower",
    kind: "tower",
    title: "The water tower",
    goal: "The house tap needs 300 kPa of water pressure. Drag the tower's tank to the right height (within 0.6 m), then test.",
    knobs: knob(5, 45, 0.5, 1),
    start: { value: 12 },
    answer: 30.5,
    text: depthText,
    judge: (height) => {
      const kpa = (calculatePressure(height, FRESH_WATER_DENSITY) - ATMOSPHERIC_PRESSURE) / 1000;
      const ok = Math.abs(height - calculateDepthForGaugePressure(TOWER_TARGET_PA, FRESH_WATER_DENSITY)) <= TOWER_TOLERANCE_M;
      return { ok, message: ok ? `${kpa.toFixed(0)} kPa at the tap, whatever the width of the pipe.` : `${kpa.toFixed(0)} kPa at the tap: ${kpa * 1000 > TOWER_TARGET_PA ? "too high" : "too low"}.` };
    },
    explain: (height) => [
      { label: "Water above the tap", value: depthText(height) },
      { label: "Gauge pressure ρgh", value: `${((calculatePressure(height, FRESH_WATER_DENSITY) - ATMOSPHERIC_PRESSURE) / 1000).toFixed(0)} kPa` },
    ],
  },
]);
