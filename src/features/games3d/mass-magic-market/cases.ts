import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import { SPEED_OF_LIGHT } from "../../../physics/core";
import { calculateConvertedFraction, calculateEnergyFromMass, calculateMassFromEnergy, calculateReactionEnergyMeV, findNuclide } from "../../../physics/nuclear";
import { HYDROGEN_ATOM_MASS_U, NEUTRON_MASS_U } from "../../../physics/nuclear/nuclides";

/**
 * The energy cases of Mass Magic Market, taken over from Energy Detective (ROADMAP task 312): E = Δm c² for the
 * Sun, for a kilogram of hydrogen and for one fusion reaction, answered by dragging a weight along a ruler.
 */
export const SOLAR_LUMINOSITY = 3.828e26;
export const SUN_TARGET_TONNES = calculateMassFromEnergy(SOLAR_LUMINOSITY) / 1e9;
export const SUN_TOLERANCE = 0.1;
export const HYDROGEN_FRACTION = calculateConvertedFraction(4 * HYDROGEN_ATOM_MASS_U, findNuclide("He-4").atomicMass);
export const HYDROGEN_TERAJOULES = calculateEnergyFromMass(HYDROGEN_FRACTION) / 1e12;
export const HYDROGEN_TOLERANCE = 15;
export const REACTION_Q = calculateReactionEnergyMeV([findNuclide("H-2").atomicMass, findNuclide("H-3").atomicMass], [findNuclide("He-4").atomicMass, NEUTRON_MASS_U]);
export const REACTION_TOLERANCE = 0.2;

export interface EnergyCase extends TuneCase {
  /** The numbers the player works from, shown as signs in the market. */
  readonly clues: readonly string[];
}

interface Spec {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly clues: readonly string[];
  readonly maximum: number;
  readonly step: number;
  readonly start: number;
  readonly truth: number;
  readonly tolerance: number;
  readonly unit: string;
  readonly decimals: number;
  readonly working: string;
}

function energyCase(spec: Spec): EnergyCase {
  const shown = (value: number) => `${value.toFixed(spec.decimals)} ${spec.unit}`;
  return {
    id: spec.id,
    title: spec.title,
    goal: spec.goal,
    clues: spec.clues,
    knobs: { value: { minimum: 0, maximum: spec.maximum, step: spec.step, drag: { x: spec.maximum / 600, y: spec.step }, keys: [["previous", "next", spec.step], ["down", "add", spec.step * 10]] } },
    start: { value: spec.start },
    answer: Number((Math.round(spec.truth / spec.step) * spec.step).toFixed(6)),
    text: shown,
    judge(value) {
      const ok = Math.abs(value - spec.truth) <= spec.tolerance;
      return { ok, message: ok ? `Case closed: ${spec.working}, so ${shown(spec.truth)}.` : `${shown(value)} is ${value > spec.truth ? "too much" : "too little"}. ${spec.clues[spec.clues.length - 1]}` };
    },
    explain: (value) => [{ label: "Your answer", value: shown(value) }, { label: "Method", value: "E = Δm c²" }],
  };
}

export const ENERGY_CASES: readonly EnergyCase[] = Object.freeze([
  energyCase({
    id: "the-sun-loses-weight", title: "The Sun loses weight",
    goal: "The Sun shines with 3.828 × 10²⁶ W. Drag to the mass it loses each second, then weigh it. Left and Right fine-tune.",
    clues: ["Power: 3.828 × 10²⁶ J every second", "c² = 8.99 × 10¹⁶ m²/s²", "Mass lost = energy ÷ c²"],
    maximum: 10, step: 0.01, start: 2, truth: SUN_TARGET_TONNES, tolerance: SUN_TOLERANCE, unit: "million tonnes", decimals: 2,
    working: `3.828 × 10²⁶ J ÷ ${(SPEED_OF_LIGHT ** 2).toExponential(2)}`,
  }),
  energyCase({
    id: "a-kilogram-of-hydrogen", title: "A kilogram of hydrogen",
    goal: "How much energy comes from fusing 1 kg of hydrogen into helium? Drag to your answer in terajoules (10¹² J), then weigh it.",
    clues: ["4 × H (1.007825 u) → He (4.002603 u)", "c² = 8.99 × 10¹⁶ m²/s²", "Missing fraction of the mass × 1 kg × c²"],
    maximum: 1000, step: 1, start: 400, truth: HYDROGEN_TERAJOULES, tolerance: HYDROGEN_TOLERANCE, unit: "TJ", decimals: 0,
    working: `${(HYDROGEN_FRACTION * 100).toFixed(2)} % of the kilogram turns into energy`,
  }),
  energyCase({
    id: "weigh-a-reaction", title: "Weigh a reaction",
    goal: "How much energy does one D + T → He-4 + n fusion release? Drag to your answer in MeV, then weigh it.",
    clues: ["Before: 2.014102 u + 3.016049 u", "After: 4.002603 u + 1.008665 u", "Δm × 931.494 MeV per u"],
    maximum: 30, step: 0.01, start: 15, truth: REACTION_Q, tolerance: REACTION_TOLERANCE, unit: "MeV", decimals: 2,
    working: `${(REACTION_Q / 931.494).toFixed(5)} u is missing`,
  }),
]);
