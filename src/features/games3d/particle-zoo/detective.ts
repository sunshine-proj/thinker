import type { ArcadeInput, ArcadeScienceItem } from "../../../game-engine/arcade/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning, type Values } from "../../../game-engine/play3d/stageTune";
import { ELECTRON_MASS, ELEMENTARY_CHARGE, PROTON_MASS, SPEED_OF_LIGHT } from "../../../physics/core";
import {
  ELECTRON_REST_ENERGY_MEV,
  calculateClassicalKineticEnergyMeV,
  calculateGyroradius,
  calculateKineticEnergyMeV,
  calculateMomentumFromKineticEnergy,
  calculateMomentumFromRadius,
} from "../../../physics/quantum";

/**
 * The detective levels of Particle Zoo, taken over from Particle Detective (ROADMAP task 304): a magnetic field bends
 * each particle into a circle, r = p / qB (src/physics/quantum/particleTracks.ts). Drag until your trial track lies
 * on the one in the chamber, then name the particle.
 */
export const DETECTIVE_TRIES = 4;
export const SPEED = 1e6;
export const FIELD = 0.01;
export const ELECTRON_FIELD = 0.5;
export const ELECTRON_RADIUS = 0.1;
export const PROTON_RATIO = PROTON_MASS / ELECTRON_MASS;
const PROTON_RADIUS = calculateGyroradius(PROTON_MASS, ELEMENTARY_CHARGE, SPEED, FIELD);
export const ELECTRON_ENERGY_MEV = calculateKineticEnergyMeV(calculateMomentumFromRadius(ELEMENTARY_CHARGE, ELECTRON_FIELD, ELECTRON_RADIUS), ELECTRON_REST_ENERGY_MEV);

export type CaseKey = "mass" | "charge" | "energy";

export interface DetectiveCase {
  readonly id: "light-or-heavy" | "heavy-nucleus" | "fast-electron";
  readonly title: string;
  readonly goal: string;
  /** Radius of the track in the chamber, m. */
  readonly measured: number;
  readonly knobs: Knobs<CaseKey>;
  readonly start: Values<CaseKey>;
  readonly drag: string;
}

const NONE = (value: number) => ({ minimum: value, maximum: value, step: 1, keys: [] as const });

export const CASES: readonly DetectiveCase[] = Object.freeze<DetectiveCase[]>([
  {
    id: "light-or-heavy", title: "Light or heavy?", goal: "A particle with charge +1 at 1000 km/s left this track. Drag until your particle's track matches, to weigh it in electron masses (within 3%).",
    measured: PROTON_RADIUS, drag: "Drag across (fine: up or down)",
    knobs: { mass: { minimum: 1, maximum: 4000, step: 1, drag: { x: 5, y: 1 }, keys: [["previous", "next", 10], ["energy-down", "energy-up", 100]] }, charge: NONE(1), energy: NONE(0) },
    start: { mass: 1000, charge: 1, energy: 0 },
  },
  {
    id: "heavy-nucleus", title: "The heavy nucleus", goal: "This nucleus, at the same speed, leaves a track 4 times as thick as a proton's: thickness grows as charge². Drag up or down for charge, across for mass in protons.",
    measured: 2 * PROTON_RADIUS, drag: "Across: mass · up or down: charge",
    knobs: { mass: { minimum: 1, maximum: 8, step: 1, drag: { x: 0.025 }, keys: [["previous", "next", 1]] }, charge: { minimum: 1, maximum: 4, step: 1, drag: { y: 0.025 }, keys: [["energy-down", "energy-up", 1]] }, energy: NONE(0) },
    start: { mass: 1, charge: 1, energy: 0 },
  },
  {
    id: "fast-electron", title: "A fast electron", goal: `A very fast electron curls to a ${ELECTRON_RADIUS * 100} cm circle in a strong ${ELECTRON_FIELD} T field. Drag until the track matches, to find its energy (within 0.5 MeV).`,
    measured: ELECTRON_RADIUS, drag: "Drag across (fine: up or down)",
    knobs: { mass: NONE(1), charge: NONE(1), energy: { minimum: 1, maximum: 300, step: 0.1, drag: { x: 0.2, y: 0.02 }, keys: [["previous", "next", 0.1], ["energy-down", "energy-up", 5]] } },
    start: { mass: 1, charge: 1, energy: 50 },
  },
]);

/** Radius of the track the trial particle would make, m. */
export function trialRadius(entry: DetectiveCase, values: Values<CaseKey>): number {
  if (entry.id === "light-or-heavy") return calculateGyroradius(values.mass * ELECTRON_MASS, ELEMENTARY_CHARGE, SPEED, FIELD);
  if (entry.id === "heavy-nucleus") return calculateGyroradius(values.mass * PROTON_MASS, values.charge * ELEMENTARY_CHARGE, SPEED, FIELD);
  return calculateMomentumFromKineticEnergy(values.energy, ELECTRON_REST_ENERGY_MEV) / (ELEMENTARY_CHARGE * ELECTRON_FIELD);
}

export function describeTrial(entry: DetectiveCase, values: Values<CaseKey>): string {
  if (entry.id === "light-or-heavy") return `${values.mass} electron masses`;
  if (entry.id === "heavy-nucleus") return `charge ${values.charge}, mass of ${values.mass} proton${values.mass === 1 ? "" : "s"}`;
  return `${values.energy.toFixed(1)} MeV`;
}

export function judgeCase(entry: DetectiveCase, values: Values<CaseKey>): { readonly ok: boolean; readonly message: string } {
  const radius = trialRadius(entry, values);
  const wider = radius > entry.measured;
  const compare = `Your track has a radius of ${radius.toFixed(3)} m, ${wider ? "wider" : "tighter"} than the ${entry.measured.toFixed(3)} m one.`;
  if (entry.id === "light-or-heavy") {
    const ok = Math.abs(values.mass - PROTON_RATIO) <= 0.03 * PROTON_RATIO;
    return { ok, message: ok ? `A match: ${values.mass} electron masses. It's a proton (1836)!` : `${compare} ${wider ? "Make it lighter." : "Make it heavier."}` };
  }
  if (entry.id === "heavy-nucleus") {
    const ok = values.charge === 2 && values.mass === 4;
    if (ok) return { ok, message: "Charge 2 and mass 4: a helium nucleus, an alpha particle!" };
    if (values.charge !== 2) return { ok, message: `A charge of ${values.charge} would make a track ${values.charge ** 2} times as thick as a proton's, not 4 times.` };
    return { ok, message: compare };
  }
  const ok = Math.abs(values.energy - ELECTRON_ENERGY_MEV) <= 0.5;
  const classical = calculateClassicalKineticEnergyMeV(calculateMomentumFromRadius(ELEMENTARY_CHARGE, ELECTRON_FIELD, ELECTRON_RADIUS), ELECTRON_MASS);
  return { ok, message: ok ? `A match at ${values.energy.toFixed(1)} MeV. The slow-speed formula ½mv² would wrongly say ${classical.toFixed(0)} MeV!` : `${compare} ${wider ? "Less energy." : "More energy."}` };
}

export interface DetectiveState {
  readonly tune: Tuning<CaseKey>;
  readonly tries: number;
  readonly judged: { readonly ok: boolean; readonly message: string } | null;
}

export const createDetective = (entry: DetectiveCase): DetectiveState => ({ tune: createTuning(entry.start), tries: 0, judged: null });

/** One frame of dialling and naming. `named` is set on the frame the player names the particle. */
export function stepDetective(entry: DetectiveCase, state: DetectiveState, input: ArcadeInput, dt: number): { readonly detective: DetectiveState; readonly named: boolean } {
  if (state.judged?.ok || state.tries >= DETECTIVE_TRIES) return { detective: state, named: false };
  const tune = stepTuning(entry.knobs, state.tune, input, dt);
  if (!input.pressed.has("smash")) return { detective: { ...state, tune }, named: false };
  return { detective: { tune, tries: state.tries + 1, judged: judgeCase(entry, tune.values) }, named: true };
}

export function explainCase(entry: DetectiveCase, state: DetectiveState): ArcadeScienceItem[] {
  const values = state.tune.values;
  const field = entry.id === "fast-electron" ? ELECTRON_FIELD : FIELD;
  const items: ArcadeScienceItem[] = [
    { label: "Your particle", value: describeTrial(entry, values) },
    { label: "Its track", value: `radius ${trialRadius(entry, values).toFixed(3)} m in ${field} T (r = p / qB)` },
    { label: "The track in the chamber", value: `radius ${entry.measured.toFixed(3)} m` },
  ];
  if (entry.id === "fast-electron") items.push({ label: "Speed", value: `p c = ${((calculateMomentumFromKineticEnergy(values.energy, ELECTRON_REST_ENERGY_MEV) * SPEED_OF_LIGHT) / ELEMENTARY_CHARGE / 1e6).toFixed(1)} MeV, almost light speed, so energy is found with relativity` });
  return items;
}
