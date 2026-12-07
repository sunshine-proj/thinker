import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import {
  calculateSemiEmpiricalBindingEnergy,
  calculateStableProtonNumber,
  countDecaysBetween,
  findNuclide,
} from "../../../physics/nuclear";

/**
 * The chart levels of Isotope Puzzle, taken over from Isotope Explorer and Nuclear Puzzle (ROADMAP task 312): place a
 * nucleus, walk it through its decays, and find where nuclei are bound most tightly.
 */
const COBALT = findNuclide("Co-60");
const IODINE = findNuclide("I-131");
const XENON = findNuclide("Xe-131");
const URANIUM = findNuclide("U-238");
const LEAD = findNuclide("Pb-206");

const SYMBOLS: Readonly<Record<number, string>> = Object.freeze({ 52: "Te", 53: "I", 54: "Xe", 55: "Cs", 80: "Hg", 81: "Tl", 82: "Pb", 83: "Bi", 84: "Po", 85: "At", 86: "Rn", 87: "Fr", 88: "Ra", 89: "Ac", 90: "Th", 91: "Pa", 92: "U", 93: "Np", 94: "Pu" });
export const chartName = (protons: number, mass: number) => `${SYMBOLS[protons] ?? `Z${protons}`}-${mass}`;

export type Decay = "alpha" | "beta-minus" | "beta-plus";
export interface Numbers { readonly protons: number; readonly mass: number }

export function afterDecay(from: Numbers, decay: Decay): Numbers {
  if (decay === "alpha") return { protons: from.protons - 2, mass: from.mass - 4 };
  return { protons: from.protons + (decay === "beta-minus" ? 1 : -1), mass: from.mass };
}

export interface Walk {
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly from: Numbers;
  readonly to: Numbers;
}

const numbers = (nuclide: { protons: number; massNumber: number }): Numbers => ({ protons: nuclide.protons, mass: nuclide.massNumber });

export const WALKS: readonly Walk[] = Object.freeze<Walk[]>([
  { id: "follow-the-beta-decay", title: "Follow the beta decay", goal: "Iodine-131, used to treat the thyroid, has too many neutrons. Pick the decay that turns it into stable xenon-131, then check.", from: numbers(IODINE), to: numbers(XENON) },
  { id: "down-the-uranium-series", title: "Down the uranium series", goal: "Walk uranium-238 all the way to stable lead-206 with alpha and beta decays, then check.", from: numbers(URANIUM), to: numbers(LEAD) },
]);

/** How many of each decay a walk needs. */
export const decaysFor = (walk: Walk) => countDecaysBetween({ protons: walk.from.protons, massNumber: walk.from.mass }, { protons: walk.to.protons, massNumber: walk.to.mass })!;

/** Liquid-drop binding energy per nucleon along the valley of stability, MeV. */
export const bindingPerNucleonAt = (mass: number) => calculateSemiEmpiricalBindingEnergy(calculateStableProtonNumber(mass), mass) / mass;
export const PEAK_VALUE = Math.max(...Array.from({ length: 247 }, (_, i) => bindingPerNucleonAt(i + 4)));
export const PEAK_TOLERANCE = 0.05;

/** Energy released when uranium-236 splits into pieces of `mass` and 236 − mass nucleons, MeV (liquid drop). */
export function splitEnergy(mass: number): number {
  const protons = Math.round((92 * mass) / 236);
  return calculateSemiEmpiricalBindingEnergy(protons, mass) + calculateSemiEmpiricalBindingEnergy(92 - protons, 236 - mass) - calculateSemiEmpiricalBindingEnergy(92, 236);
}
const SPLITS = Array.from({ length: 99 }, (_, i) => i + 20);
export const BEST_SPLIT = SPLITS.reduce((best, mass) => (splitEnergy(mass) > splitEnergy(best) ? mass : best), 20);
export const SPLIT_TOLERANCE_MEV = 3;

export interface ChartCase extends TuneCase {
  readonly kind: "place" | "peak" | "split";
}

const knob = (minimum: number, maximum: number, step: number): TuneCase["knobs"] => ({
  value: { minimum, maximum, step, drag: { x: (maximum - minimum) / 500, y: (maximum - minimum) / 300 }, keys: [["removeN", "addN", step], ["removeP", "addP", step * 10]] },
});

export const COBALT_CASE: ChartCase = {
  id: "find-cobalt-60",
  kind: "place",
  title: "Find cobalt-60",
  goal: "Cobalt-60 is used in radiotherapy. Cobalt has 27 protons: drag in the neutrons that make it cobalt-60, then test.",
  knobs: knob(20, 45, 1),
  start: { value: 27 },
  answer: COBALT.massNumber - COBALT.protons,
  text: (neutrons) => `27 protons, ${neutrons} neutrons`,
  judge(neutrons) {
    const ok = neutrons === COBALT.massNumber - COBALT.protons;
    return { ok, message: ok ? "Cobalt-60: 27 + 33 = 60 particles. It decays to nickel-60 with a half-life of 5.3 years." : `That is cobalt-${27 + neutrons}, not cobalt-60.` };
  },
  explain: (neutrons) => [{ label: "Mass number", value: `A = Z + N = 27 + ${neutrons} = ${27 + neutrons}` }],
};

export const PEAK_CASE: ChartCase = {
  id: "the-most-stable-nucleus",
  kind: "peak",
  title: "The tightest nucleus",
  goal: "The curve shows how tightly each particle is held. Drag the marker to the top, then test.",
  knobs: knob(4, 250, 1),
  start: { value: 12 },
  answer: Array.from({ length: 247 }, (_, i) => i + 4).reduce((best, mass) => (bindingPerNucleonAt(mass) > bindingPerNucleonAt(best) ? mass : best), 4),
  text: (mass) => `${mass} particles`,
  judge(mass) {
    const value = bindingPerNucleonAt(mass);
    const ok = PEAK_VALUE - value <= PEAK_TOLERANCE;
    return { ok, message: ok ? `${value.toFixed(2)} MeV per particle: near iron and nickel nuclei are held the tightest.` : `${value.toFixed(2)} MeV per particle. ${mass < 60 ? "Heavier" : "Lighter"} nuclei are held tighter.` };
  },
  explain: (mass) => [{ label: "Binding energy per particle", value: `${bindingPerNucleonAt(mass).toFixed(2)} MeV` }, { label: "Highest on the curve", value: `${PEAK_VALUE.toFixed(2)} MeV` }],
};

export const SPLIT_CASE: ChartCase = {
  id: "split-the-uranium",
  kind: "split",
  title: "Split the uranium",
  goal: "Uranium-235 has swallowed a neutron. Drag the cut to the split that would release the most energy, then split it.",
  knobs: knob(20, 118, 1),
  start: { value: 30 },
  answer: BEST_SPLIT,
  text: (mass) => `pieces of ${mass} and ${236 - mass}`,
  judge(mass) {
    const energy = splitEnergy(mass);
    const ok = splitEnergy(BEST_SPLIT) - energy <= SPLIT_TOLERANCE_MEV;
    return { ok, message: ok ? `${energy.toFixed(0)} MeV from one nucleus! (Real uranium usually splits a little unevenly.)` : `${energy.toFixed(0)} MeV. Another split gives more.` };
  },
  explain: (mass) => [{ label: "Released", value: `${splitEnergy(mass).toFixed(1)} MeV` }, { label: "Why", value: "the two pieces hold their particles more tightly than uranium did" }],
};

/** The chart levels in order: a placement, the two walks, then the two binding-energy puzzles. */
export type ChartLevel = { readonly kind: "tune"; readonly case: ChartCase } | { readonly kind: "walk"; readonly walk: Walk };
export const CHART_LEVELS: readonly ChartLevel[] = Object.freeze<ChartLevel[]>([
  { kind: "tune", case: COBALT_CASE },
  { kind: "walk", walk: WALKS[0]! },
  { kind: "walk", walk: WALKS[1]! },
  { kind: "tune", case: PEAK_CASE },
  { kind: "tune", case: SPLIT_CASE },
]);
