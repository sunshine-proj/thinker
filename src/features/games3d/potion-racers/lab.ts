import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { STEEL_DENSITY } from "../../../physics/core";
import {
  calculateSphereReynolds,
  calculateStokesFallDistance,
  calculateStokesTerminalSpeed,
  calculateStokesTimeConstant,
  calculateViscosityFromFall,
} from "../../../physics/fluids";

/**
 * The laboratory levels of Potion Racers, taken over from Honey Drop Race (ROADMAP task 308), with Stokes' law
 * (src/physics/fluids/stokes.ts). One thing is set by dragging, then the ball is dropped.
 */
const GLYCEROL = { density: 1261, viscosity: 1.41 };
const HONEY_DENSITY = 1420;
export const WATCH = Object.freeze({ radius: 0.001, seconds: 12, toleranceCm: 0.4 });
export const JAR = Object.freeze({ radius: 0.0015, distance: 0.1, seconds: 25, tolerance: 0.03 });
export const REYNOLDS_BAND = Object.freeze({ lowest: 0.8, highest: 1 });

export interface LabCase extends TuneCase {
  readonly kind: "watch" | "jar" | "biggest";
}

const knob = (minimum: number, maximum: number, step: number, sign: 1 | -1): TuneCase["knobs"] => ({
  value: {
    minimum,
    maximum,
    step,
    drag: { x: step, y: (sign * (maximum - minimum)) / 300 },
    keys: [["less", "more", step], sign === 1 ? ["down", "up", step * 10] : ["up", "down", step * 10]],
  },
});

/** Depth reached by the stopwatch ball, cm. */
export function watchDepthCm(): number {
  const speed = calculateStokesTerminalSpeed(STEEL_DENSITY, GLYCEROL.density, WATCH.radius, GLYCEROL.viscosity);
  const tau = calculateStokesTimeConstant(STEEL_DENSITY, GLYCEROL.density, WATCH.radius, GLYCEROL.viscosity);
  return 100 * calculateStokesFallDistance(speed, tau, WATCH.seconds);
}

/** Seconds the jar ball takes between the marks in a liquid of this viscosity. */
export const jarSeconds = (viscosity: number) => JAR.distance / calculateStokesTerminalSpeed(STEEL_DENSITY, HONEY_DENSITY, JAR.radius, viscosity);
export const jarViscosity = () => calculateViscosityFromFall(STEEL_DENSITY, HONEY_DENSITY, JAR.radius, JAR.distance / JAR.seconds);

export function reynoldsOf(radiusMm: number): number {
  const speed = calculateStokesTerminalSpeed(STEEL_DENSITY, GLYCEROL.density, radiusMm / 1000, GLYCEROL.viscosity);
  return calculateSphereReynolds(GLYCEROL.density, speed, radiusMm / 1000, GLYCEROL.viscosity);
}

export const LAB_CASES: readonly LabCase[] = Object.freeze<LabCase[]>([
  {
    id: "stopwatch",
    kind: "watch",
    title: "The stopwatch",
    goal: "A 1 mm steel marble sinks through Dragon Syrup for 12 seconds. Drag the flag to where it will be, then drop it.",
    knobs: knob(1, 20, 0.1, -1),
    start: { value: 4 },
    answer: 12.2,
    text: (cm) => `flag at ${cm.toFixed(1)} cm`,
    judge: (cm) => {
      const depth = watchDepthCm();
      const ok = Math.abs(cm - depth) <= WATCH.toleranceCm;
      return { ok, message: ok ? `Spot on: after 12 s it is ${depth.toFixed(1)} cm down, sinking steadily.` : `It reached ${depth.toFixed(1)} cm, ${cm > depth ? "short of" : "past"} your flag.` };
    },
    explain: () => [{ label: "Terminal speed", value: `${(calculateStokesTerminalSpeed(STEEL_DENSITY, GLYCEROL.density, WATCH.radius, GLYCEROL.viscosity) * 1000).toFixed(1)} mm/s` }],
  },
  {
    id: "mystery-jar",
    kind: "jar",
    title: "The honey jar",
    goal: "A 1.5 mm steel marble takes 25 s to sink 10 cm in the honey. Drag your jar thicker or thinner until your marble keeps the same time.",
    knobs: knob(1, 16, 0.1, 1),
    start: { value: 3 },
    answer: 7.9,
    text: (viscosity) => `your jar: ${viscosity.toFixed(1)} Pa·s`,
    judge: (viscosity) => {
      const seconds = jarSeconds(viscosity);
      const ok = Math.abs(viscosity - jarViscosity()) / jarViscosity() <= JAR.tolerance;
      return { ok, message: ok ? `Your marble took ${seconds.toFixed(1)} s too: you measured the honey!` : `Yours took ${seconds.toFixed(1)} s, not 25 s: make it ${seconds > JAR.seconds ? "thinner" : "thicker"}.` };
    },
    explain: (viscosity) => [
      { label: "Your jar", value: `${viscosity.toFixed(1)} Pa·s, ${jarSeconds(viscosity).toFixed(1)} s for 10 cm` },
      { label: "μ = 2Δρ g r² / 9v", value: `${jarViscosity().toFixed(2)} Pa·s` },
    ],
  },
  {
    id: "biggest-marble",
    kind: "biggest",
    title: "How big?",
    goal: "Stokes' law only works while the Reynolds number stays below 1. Drag to the biggest steel marble for Dragon Syrup (Re 0.8 to 1).",
    knobs: knob(0.5, 6, 0.05, 1),
    start: { value: 1.5 },
    answer: 3.7,
    text: (mm) => `radius ${mm.toFixed(2)} mm`,
    judge: (mm) => {
      const reynolds = reynoldsOf(mm);
      const ok = reynolds >= REYNOLDS_BAND.lowest && reynolds <= REYNOLDS_BAND.highest;
      return { ok, message: ok ? `Re = ${reynolds.toFixed(2)}: still smooth flow, and as big as it gets.` : reynolds > 1 ? `Re = ${reynolds.toFixed(2)}: the flow swirls and the simple law fails. Smaller!` : `Re = ${reynolds.toFixed(2)}: still smooth, so you can go bigger.` };
    },
    explain: (mm) => [{ label: "Reynolds number ρvd/μ", value: reynoldsOf(mm).toFixed(2) }],
  },
]);
