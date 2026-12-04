import type { ArcadeInput, ArcadeScienceItem } from "../../../game-engine/arcade/arcadeTypes";
import { createTuning, stepTuning, type Knobs, type Tuning, type Values } from "../../../game-engine/play3d/stageTune";
import { ELECTRON_MASS, NEUTRON_MASS } from "../../../physics/core";
import { calculateElectronWavelengthFromVoltage, calculateMatterFringeSpacing, calculateSpeedForWavelength, calculateWavelengthFromSpeed } from "../../../physics/quantum";

/**
 * The matter-wave levels of Double-Slit Paintball, taken over from Wave or Particle? (ROADMAP task 304): every moving
 * particle has a wavelength λ = h / p (src/physics/quantum/matterWaves.ts). Drag the beam faster or slower, then fire.
 */
export const BEAM_TRIES = 4;
export const SLITS_M = 1e-6;
export const SCREEN_M = 1;
export const CRYSTAL_M = 0.1e-9;
export const FRINGE_M = 0.2e-3;
export const REFERENCE_VOLTS = 100;

export interface BeamCase {
  readonly id: "tune-the-electron" | "space-the-fringes" | "match-the-neutron";
  readonly title: string;
  readonly goal: string;
  readonly unit: "V" | "m/s";
  readonly knobs: Knobs<"beam">;
  readonly start: Values<"beam">;
}

/** Actions: ← → fine, ↑ ↓ coarse. */
const knob = (minimum: number, maximum: number, step: number, fine: number, coarse: number): Knobs<"beam"> => ({
  beam: { minimum, maximum, step, drag: { x: fine === 1 ? 0.6 : 6, y: fine === 1 ? 0.1 : 1 }, keys: [["narrower-slits", "wider-slits", fine], ["closer", "wider-apart", coarse]] },
});

export const BEAMS: readonly BeamCase[] = Object.freeze<BeamCase[]>([
  { id: "tune-the-electron", title: "Tune the electron", goal: "Atoms in a crystal sit 0.1 nm apart. Drag across to set the voltage so each electron's wavelength fits them (within 5%), then fire.", unit: "V", knobs: knob(10, 500, 1, 1, 10), start: { beam: 50 } },
  { id: "space-the-fringes", title: "Space the fringes", goal: "Slits 1 µm apart, a screen 1 m away. Set the voltage so the bright stripes land 0.2 mm apart (within 5%), then fire.", unit: "V", knobs: knob(10, 200, 1, 1, 10), start: { beam: 100 } },
  { id: "match-the-neutron", title: "Match the neutron", goal: "Electrons pushed by 100 V scatter nicely off a crystal. Set a neutron's speed so it has the same wavelength (within 3%), then fire.", unit: "m/s", knobs: knob(500, 6000, 10, 10, 100), start: { beam: 2000 } },
]);

/** The wavelength of the beam as set, m. */
export const beamWavelength = (entry: BeamCase, value: number): number => (entry.id === "match-the-neutron" ? calculateWavelengthFromSpeed(NEUTRON_MASS, value) : calculateElectronWavelengthFromVoltage(value));

/** The wavelength asked for, m. */
export function targetWavelength(entry: BeamCase): number {
  if (entry.id === "tune-the-electron") return CRYSTAL_M;
  if (entry.id === "space-the-fringes") return (FRINGE_M * SLITS_M) / SCREEN_M;
  return calculateElectronWavelengthFromVoltage(REFERENCE_VOLTS);
}

export const fringeSpacing = (wavelength: number) => calculateMatterFringeSpacing(wavelength, SCREEN_M, SLITS_M);

export function judgeBeam(entry: BeamCase, value: number): { readonly ok: boolean; readonly message: string } {
  const wavelength = beamWavelength(entry, value);
  const target = targetWavelength(entry);
  const ok = Math.abs(wavelength - target) <= (entry.id === "match-the-neutron" ? 0.03 : 0.05) * target;
  const long = wavelength > target;
  const nm = (wavelength * 1e9).toFixed(3);
  if (entry.id === "tune-the-electron") return { ok, message: ok ? `${value} V gives ${nm} nm: a wave just the size of the gaps between atoms!` : `${value} V gives ${nm} nm, too ${long ? "long: push harder" : "short: push more gently"}.` };
  if (entry.id === "space-the-fringes") {
    const spacing = (fringeSpacing(wavelength) * 1000).toFixed(3);
    return { ok, message: ok ? `Stripes ${spacing} mm apart, exactly as ordered.` : `The stripes are ${spacing} mm apart, too ${long ? "wide: raise" : "narrow: lower"} the voltage.` };
  }
  const heavier = Math.round(NEUTRON_MASS / ELECTRON_MASS);
  return { ok, message: ok ? `A neutron at ${value} m/s matches. It is ${heavier} times heavier than the electron, so it needs far less speed.` : `At ${value} m/s the neutron's wave is ${nm} nm, too ${long ? "long: speed it up" : "short: slow it down"}.` };
}

export interface BeamState {
  readonly tune: Tuning<"beam">;
  readonly shots: number;
  readonly judged: { readonly ok: boolean; readonly message: string; readonly value: number } | null;
  /** Fire was already down last frame. */
  readonly firing: boolean;
}

export const createBeam = (entry: BeamCase): BeamState => ({ tune: createTuning(entry.start), shots: 0, judged: null, firing: false });

export function stepBeam(entry: BeamCase, state: BeamState, input: ArcadeInput, dt: number): { readonly beam: BeamState; readonly fired: boolean } {
  if (state.judged?.ok || state.shots >= BEAM_TRIES) return { beam: state, fired: false };
  const tune = stepTuning(entry.knobs, state.tune, input, dt);
  const firing = input.held.has("fire") || input.held.has("fire-key");
  const fired = firing && !state.firing;
  const value = tune.values.beam;
  return { beam: { tune, firing, shots: state.shots + (fired ? 1 : 0), judged: fired ? { ...judgeBeam(entry, value), value } : state.judged }, fired };
}

export const beamText = (entry: BeamCase, value: number) => `${value} ${entry.unit}`;

export function explainBeam(entry: BeamCase, state: BeamState): ArcadeScienceItem[] {
  const value = state.tune.values.beam;
  const wavelength = beamWavelength(entry, value);
  const items: ArcadeScienceItem[] = [
    { label: entry.unit === "V" ? "Accelerating voltage" : "Neutron speed", value: beamText(entry, value) },
    { label: "Wavelength λ = h / p", value: `${(wavelength * 1e9).toFixed(4)} nm` },
    { label: "Wanted", value: `${(targetWavelength(entry) * 1e9).toFixed(4)} nm` },
  ];
  if (entry.id === "space-the-fringes") items.push({ label: "Stripe spacing λL/d", value: `${(fringeSpacing(wavelength) * 1000).toFixed(3)} mm` });
  if (entry.id === "match-the-neutron") items.push({ label: "Exact speed", value: `${calculateSpeedForWavelength(NEUTRON_MASS, targetWavelength(entry)).toFixed(0)} m/s` });
  return items;
}
