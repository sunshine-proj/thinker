import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import {
  calculateCoulombBarrierMeV,
  calculateEnergyPerKilogram,
  calculateGamowEnergyKeV,
  calculateKeVFromTemperature,
  calculateReactionEnergyMeV,
  calculateTemperatureFromKeV,
  calculateTunnellingRateFactor,
  findNuclide,
} from "../../../physics/nuclear";
import { NEUTRON_MASS_U } from "../../../physics/nuclear/nuclides";

/**
 * Everything Star Furnace asks for (ROADMAP tasks 312, 313): ten stars, whose hydrogen fusion rate follows the
 * temperature-dependent tunnelling factor, then the three problems of Fusion Simulator with deuterium and tritium
 * fuel. Each is one setting made by dragging and then tried.
 */
/** The Sun's core temperature, K. */
export const SUN_CORE_KELVIN = 15.7e6;
const PROTON_GAMOW_KEV = calculateGamowEnergyKeV(1, 1, 0.5);
export const PROTON_BARRIER_KEV = calculateCoulombBarrierMeV(1, 1, 1, 1) * 1000;
/** Temperature at which the typical thermal energy kT would equal the classical barrier. */
export const CLASSICAL_KELVIN = calculateTemperatureFromKeV(PROTON_BARRIER_KEV);
/** Hydrogen fusion rate compared with the Sun's core. */
export const fusionRate = (kelvin: number) => calculateTunnellingRateFactor(PROTON_GAMOW_KEV, kelvin) / calculateTunnellingRateFactor(PROTON_GAMOW_KEV, SUN_CORE_KELVIN);

const D = findNuclide("H-2").atomicMass;
const T = findNuclide("H-3").atomicMass;
export const DT_Q_MEV = calculateReactionEnergyMeV([D, T], [findNuclide("He-4").atomicMass, NEUTRON_MASS_U]);
export const DT_BARRIER_KEV = calculateCoulombBarrierMeV(1, 2, 1, 3) * 1000;
export const DT_ENERGY_PER_KG = calculateEnergyPerKilogram(DT_Q_MEV, D + T);
export const BARRIER_TOLERANCE_KEV = 15;
export const TARGET_KEV = 10;
export const TEMPERATURE_TOLERANCE = 0.05;
export const HEAT_TARGET_JOULES = 1e12;
export const FUEL_TOLERANCE = 0.03;

export interface FurnaceCase extends TuneCase {
  readonly kind: "star" | "barrier" | "temperature" | "fuel";
  /** The star's colour, for the picture. */
  readonly colour: string;
}

const knob = (minimum: number, maximum: number, step: number): TuneCase["knobs"] => ({
  value: { minimum, maximum, step, drag: { x: step, y: (maximum - minimum) / 300 }, keys: [["less", "more", step], ["down", "up", step * 10]] },
});

export const formatRate = (rate: number) => (rate >= 10 ? `${rate.toFixed(0)}×` : rate >= 0.1 ? `${rate.toFixed(2)}×` : `${rate.toExponential(1)}×`);

/** The temperature, MK on the knob's steps, that gives the geometric middle of a brightness range. */
function temperatureFor(low: number, high: number): number {
  const target = Math.sqrt(low * high);
  let cold = 1;
  let hot = 60;
  for (let i = 0; i < 50; i += 1) {
    const middle = (cold + hot) / 2;
    if (fusionRate(middle * 1e6) < target) cold = middle;
    else hot = middle;
  }
  return Math.round(hot * 10) / 10;
}

function star(index: number, title: string, goal: string, low: number, high: number, colour: string): FurnaceCase {
  return {
    id: `star-${index}`,
    kind: "star",
    colour,
    title,
    goal,
    knobs: knob(1, 60, 0.1),
    start: { value: 5 },
    answer: temperatureFor(low, high),
    text: (megakelvin) => `core ${megakelvin.toFixed(1)} million K`,
    judge(megakelvin) {
      const rate = fusionRate(megakelvin * 1e6);
      const ok = rate >= low && rate <= high;
      return { ok, message: ok ? `It shines! Fusion at ${formatRate(rate)} the Sun's rate.` : rate < low ? `Only ${formatRate(rate)} the Sun's rate. Hotter!` : `${formatRate(rate)} the Sun's rate: too fierce. Cooler!` };
    },
    explain: (megakelvin) => [
      { label: "Proton energy kT", value: `${calculateKeVFromTemperature(megakelvin * 1e6).toFixed(2)} keV` },
      { label: "Coulomb barrier", value: `${PROTON_BARRIER_KEV.toFixed(0)} keV` },
      { label: "Without tunnelling you would need", value: `${(CLASSICAL_KELVIN / 1e9).toFixed(1)} billion K` },
      { label: "Fusion rate", value: `${formatRate(fusionRate(megakelvin * 1e6))} the Sun's` },
    ],
  };
}

const barrier: FurnaceCase = {
  id: "climb-the-barrier",
  kind: "barrier",
  colour: "#a5d8ff",
  title: "Climb the barrier",
  goal: "Throw a deuteron at a triton, head-on, with just enough energy for them to touch (nuclear radius 1.2 fm × A^⅓ each). Drag to set the energy, then fire.",
  knobs: knob(50, 1500, 5),
  start: { value: 200 },
  answer: Math.round(DT_BARRIER_KEV / 5) * 5,
  text: (kev) => `throw with ${kev.toFixed(0)} keV`,
  judge(kev) {
    const ok = Math.abs(kev - DT_BARRIER_KEV) <= BARRIER_TOLERANCE_KEV;
    return { ok, message: ok ? `They touch! The barrier at 3.24 fm is ${DT_BARRIER_KEV.toFixed(0)} keV.` : kev < DT_BARRIER_KEV ? "They stop short and bounce apart: more energy." : "They touch with energy to spare: use less." };
  },
  explain: (kev) => [
    { label: "Your energy", value: `${kev.toFixed(0)} keV` },
    { label: "Barrier at contact (3.24 fm)", value: `1.44 MeV·fm / 3.24 fm = ${DT_BARRIER_KEV.toFixed(0)} keV` },
    { label: "As a temperature", value: `${(calculateTemperatureFromKeV(DT_BARRIER_KEV) / 1e9).toFixed(1)} billion K` },
  ],
};

const TARGET_MEGAKELVIN = calculateTemperatureFromKeV(TARGET_KEV) / 1e6;
const temperature: FurnaceCase = {
  id: "heat-the-plasma",
  kind: "temperature",
  colour: "#ffa94d",
  title: "Heat the plasma",
  goal: `A fusion reactor wants its particles to carry a typical energy kT of ${TARGET_KEV} keV. Drag the plasma to that temperature (within ${TEMPERATURE_TOLERANCE * 100} %), then test.`,
  knobs: knob(1, 400, 1),
  start: { value: 40 },
  answer: Math.round(TARGET_MEGAKELVIN),
  text: (megakelvin) => `plasma ${megakelvin.toFixed(0)} million K`,
  judge(megakelvin) {
    const ok = Math.abs(megakelvin - TARGET_MEGAKELVIN) / TARGET_MEGAKELVIN <= TEMPERATURE_TOLERANCE;
    const energy = calculateKeVFromTemperature(megakelvin * 1e6).toFixed(1);
    return { ok, message: ok ? `kT = ${energy} keV. That is far hotter than the Sun's core!` : `kT is ${energy} keV: ${megakelvin < TARGET_MEGAKELVIN ? "hotter" : "cooler"}.` };
  },
  explain: (megakelvin) => [
    { label: "Your plasma", value: `kT = ${calculateKeVFromTemperature(megakelvin * 1e6).toFixed(2)} keV` },
    { label: `Needed for ${TARGET_KEV} keV`, value: `T = E/k = ${TARGET_MEGAKELVIN.toFixed(0)} million K` },
  ],
};

const FUEL_GRAMS = (HEAT_TARGET_JOULES / DT_ENERGY_PER_KG) * 1000;
const fuel: FurnaceCase = {
  id: "how-much-fuel",
  kind: "fuel",
  colour: "#b9ff5a",
  title: "How much fuel?",
  goal: `Each deuterium–tritium fusion gives ${DT_Q_MEV.toFixed(1)} MeV. Make a fuel pellet that gives exactly 1 terajoule (within ${FUEL_TOLERANCE * 100} %), then burn it.`,
  knobs: knob(0.1, 10, 0.05),
  start: { value: 6 },
  answer: Math.round(FUEL_GRAMS * 20) / 20,
  text: (grams) => `pellet ${grams.toFixed(2)} g`,
  judge(grams) {
    const ok = Math.abs(grams - FUEL_GRAMS) / FUEL_GRAMS <= FUEL_TOLERANCE;
    const joules = ((grams / 1000) * DT_ENERGY_PER_KG / 1e12).toFixed(2);
    return { ok, message: ok ? `${joules} TJ from a few grams: as much as burning about 34 tonnes of coal.` : `That pellet gives ${joules} TJ: ${grams < FUEL_GRAMS ? "more" : "less"} fuel.` };
  },
  explain: (grams) => [
    { label: "Energy per kilogram of D–T", value: `${(DT_ENERGY_PER_KG / 1e14).toFixed(2)}×10¹⁴ J` },
    { label: "Your pellet", value: `${((grams / 1000) * DT_ENERGY_PER_KG / 1e12).toFixed(2)} TJ` },
  ],
};

export const FURNACES: readonly FurnaceCase[] = Object.freeze<FurnaceCase[]>([
  star(1, "Light the Sun", "Heat the core until hydrogen fuses as fast as in our Sun (½ to 2 times the Sun's rate).", 0.5, 2, "#ffd43b"),
  star(2, "Red dwarf", "A small, cool star: make it shine at only 1–5 % of the Sun's fusion rate.", 0.01, 0.05, "#ff6b6b"),
  star(3, "Big bright star", "A heavy star burns its hydrogen 30–100 times faster than the Sun.", 30, 100, "#74c0fc"),
  star(4, "Orange dwarf", "A smallish orange star, fusing at 10–30 % of the Sun's rate.", 0.1, 0.3, "#ffa94d"),
  star(5, "Sun's twin", "Exactly like the Sun this time: 0.9 to 1.1 times its fusion rate.", 0.9, 1.1, "#ffd43b"),
  star(6, "Bright white", "A white star fusing 5–15 times faster than the Sun.", 5, 15, "#f1f3f5"),
  star(7, "Faint ember", "The faintest star yet: just 0.1–0.3 % of the Sun's rate.", 0.001, 0.003, "#e03131"),
  star(8, "Hot white star", "A hot white star fusing 15–22 times faster than the Sun.", 15, 22, "#e7f5ff"),
  star(9, "Blazing core", "40–52 times the Sun's rate: about as hot as this furnace can go. Such stars live only a few million years.", 40, 52, "#a5d8ff"),
  star(10, "Grand finale", "A precise one: 3 to 3.5 times the Sun's rate. A small change in temperature makes a big change in fusion!", 3, 3.5, "#fff3bf"),
  barrier,
  temperature,
  fuel,
]);

export const furnaceOf = (level: number): FurnaceCase => FURNACES[Math.min(FURNACES.length - 1, Math.max(0, level))] as FurnaceCase;
