import type { TuneCase } from "../../../game-engine/play3d/tuneCase";
import {
  calculateDaughterPeakTime,
  calculateHalfLifeFromActivities,
  calculateMixedActivityFraction,
  calculateRemainingFraction,
  calculateTimeForMixedActivity,
  type ActivityComponent,
} from "../../../physics/nuclear";

/**
 * The finds of Fossil Detective and the three decay problems taken over from Half-Life Challenge
 * (ROADMAP tasks 312, 313). A find is dated from how much of its radioactive clock is left.
 */
export const CLOCKS = Object.freeze([
  { name: "carbon-14", halfLifeYears: 5730 },
  { name: "potassium-40", halfLifeYears: 1.25e9 },
]);
/** Below or above these remaining fractions the lab cannot measure the change reliably. */
export const MEASURABLE = Object.freeze({ minimum: 0.001, maximum: 0.999 });
export const AGE_TOLERANCE = 0.1;

export interface Find { readonly name: string; readonly ageYears: number }
export interface Dig {
  readonly title: string;
  readonly goal: string;
  readonly finds: readonly Find[];
  /** The player picks the clock (carbon-14 or potassium-40). */
  readonly chooseClock?: boolean;
}

const f = (name: string, ageYears: number): Find => ({ name, ageYears });

export const DIGS: readonly Dig[] = Object.freeze<Dig[]>([
  { title: "Ice-age bones", goal: "Use the carbon-14 clock. Each half-life, half of what is left decays.", finds: [f("Mammoth bone", 5730), f("Sabre-tooth skull", 11_460), f("Cave campfire", 17_190)] },
  { title: "Museum mysteries", goal: "Date the mummy, the Viking ship and the ice-age wolf to within 10 %.", finds: [f("Mummy wrapping", 4500), f("Viking ship", 1100), f("Ice-age wolf", 30_000)] },
  { title: "Choose your clock", goal: "Some finds are far too old for carbon-14. Pick the right clock for each.", finds: [f("Dinosaur bone (in volcanic ash)", 66e6), f("Moon rock", 4.4e9), f("Mammoth tooth", 20_000)], chooseClock: true },
  { title: "Old campsites", goal: "Three campfires. Not every age is a whole number of half-lives!", finds: [f("Recent campfire", 2865), f("Older campfire", 8595), f("Oldest hearth", 22_920)] },
  { title: "Ancient city", goal: "Date three finds from an ancient city with the carbon-14 clock.", finds: [f("Wooden door", 3000), f("Grain store", 7000), f("First wall", 12_000)] },
  { title: "Cave paintings", goal: "Very old charcoal: lots of half-lives have passed.", finds: [f("Horse painting", 17_000), f("Hand print", 21_000), f("Bison painting", 25_000)] },
  { title: "Volcano rocks", goal: "Rocks from old volcanoes. Carbon-14 is no use here: pick the slow clock.", finds: [f("Old lava", 2.5e9), f("Ash layer", 300e6), f("Basalt", 625e6)], chooseClock: true },
  { title: "Mixed museum", goal: "A bone, a fossil and a dinosaur. Choose the right clock each time.", finds: [f("Deer antler", 9000), f("Ichthyosaur (in ash)", 150e6), f("Cave bear", 33_000)], chooseClock: true },
  { title: "Earth's oldest", goal: "Some of the oldest rocks on Earth, and one younger find.", finds: [f("Ancient crystal", 3.8e9), f("Banded rock", 1.9e9), f("Mammoth hair", 32_000)], chooseClock: true },
  { title: "Grand exhibition", goal: "Four finds for the grand exhibition, from a castle to the Moon.", finds: [f("Dinosaur egg (in ash)", 66e6), f("Neolithic bowl", 12_000), f("Moon dust", 4.5e9), f("Castle beam", 900)], chooseClock: true },
]);

export const remainingIn = (find: Find, clock: number) => calculateRemainingFraction(CLOCKS[clock]!.halfLifeYears, find.ageYears);

export type DatingResult = "right" | "wrong-age" | "all-gone" | "barely-changed";

export function dateFind(find: Find, clock: number, halfLives: number): DatingResult {
  const fraction = remainingIn(find, clock);
  if (fraction < MEASURABLE.minimum) return "all-gone";
  if (fraction > MEASURABLE.maximum) return "barely-changed";
  const guess = halfLives * CLOCKS[clock]!.halfLifeYears;
  return Math.abs(guess / find.ageYears - 1) <= AGE_TOLERANCE ? "right" : "wrong-age";
}

export function formatYears(years: number): string {
  if (years >= 1e9) return `${(years / 1e9).toFixed(2)} billion years`;
  if (years >= 1e6) return `${(years / 1e6).toFixed(1)} million years`;
  return `${Math.round(years).toLocaleString("en-GB")} years`;
}

export const PARENT_HOURS = 66;
export const DAUGHTER_HOURS = 6.01;
export const PEAK_TOLERANCE_HOURS = 1.5;
export const READING_START = 640;
export const READING_END = 40;
export const READING_HOURS = 14;
export const READING_TOLERANCE = 0.1;
export const MIXTURE: readonly ActivityComponent[] = Object.freeze([{ initialShare: 0.5, halfLife: 8.02 }, { initialShare: 0.5, halfLife: 0.25 }]);
export const MIXTURE_TARGET = 0.3;
export const MIXTURE_TOLERANCE_DAYS = 0.3;

export interface DecayCase extends TuneCase {
  readonly kind: "chain" | "readings" | "mixture";
}

const knob = (minimum: number, maximum: number, step: number): TuneCase["knobs"] => ({
  value: { minimum, maximum, step, drag: { x: (maximum - minimum) / 600, y: (maximum - minimum) / 300 }, keys: [["less", "more", step], ["down", "up", step * 10]] },
});

const PEAK_HOURS = calculateDaughterPeakTime(PARENT_HOURS, DAUGHTER_HOURS);
const HALF_LIFE_HOURS = calculateHalfLifeFromActivities(READING_START, READING_END, READING_HOURS);
const MIXTURE_DAYS = calculateTimeForMixedActivity(MIXTURE, MIXTURE_TARGET);

export const DECAY_CASES: readonly DecayCase[] = Object.freeze<DecayCase[]>([
  {
    id: "milk-the-generator",
    kind: "chain",
    title: "Milk the generator",
    goal: `Molybdenum-99 (half-life ${PARENT_HOURS} h) decays into technetium-99m (half-life ${DAUGHTER_HOURS} h). Drag the clock to the moment there is most technetium (within ${PEAK_TOLERANCE_HOURS} h), then milk the generator.`,
    knobs: knob(0, 100, 0.5),
    start: { value: 5 },
    answer: Math.round(PEAK_HOURS * 2) / 2,
    text: (hours) => `after ${hours.toFixed(1)} h`,
    judge(hours) {
      const ok = Math.abs(hours - PEAK_HOURS) <= PEAK_TOLERANCE_HOURS;
      return { ok, message: ok ? `The most technetium: it decays exactly as fast as it is made, at ${PEAK_HOURS.toFixed(1)} h.` : hours < PEAK_HOURS ? "Too early: technetium is still building up." : "Too late: the technetium is already running down." };
    },
    explain: () => [{ label: "Peak of the daughter", value: "t = ln(λ₂/λ₁) / (λ₂ − λ₁)" }, { label: "Half-lives", value: `parent ${PARENT_HOURS} h, daughter ${DAUGHTER_HOURS} h` }],
  },
  {
    id: "read-the-decay",
    kind: "readings",
    title: "Read the decay",
    goal: `A sample clicks at ${READING_START} a second, and ${READING_HOURS} hours later at ${READING_END}. Bend the decay curve through the second reading by dragging its half-life, then check.`,
    knobs: knob(0.5, 10, 0.05),
    start: { value: 7 },
    answer: Math.round(HALF_LIFE_HOURS * 20) / 20,
    text: (hours) => `half-life ${hours.toFixed(2)} h`,
    judge(hours) {
      const ok = Math.abs(hours - HALF_LIFE_HOURS) <= READING_TOLERANCE;
      const left = READING_START * calculateRemainingFraction(hours, READING_HOURS);
      return { ok, message: ok ? `${READING_START} → ${READING_END} is four halvings in ${READING_HOURS} h.` : `That half-life would leave ${left.toFixed(0)} Bq, not ${READING_END}.` };
    },
    explain: (hours) => [{ label: `Your curve after ${READING_HOURS} h`, value: `${(READING_START * calculateRemainingFraction(hours, READING_HOURS)).toFixed(0)} Bq` }, { label: "Half-life", value: "T½ = t ln 2 / ln(A₀/A)" }],
  },
  {
    id: "the-mixed-sample",
    kind: "mixture",
    title: "The mixed sample",
    goal: `Half of a sample's activity is iodine-131 (half-life 8 days), half an isotope that lasts 6 hours. Drag to the day its activity is down to ${MIXTURE_TARGET * 100} % (within ${MIXTURE_TOLERANCE_DAYS} days), then measure.`,
    knobs: knob(0, 20, 0.1),
    start: { value: 2 },
    answer: Math.round(MIXTURE_DAYS * 10) / 10,
    text: (days) => `day ${days.toFixed(1)}`,
    judge(days) {
      const ok = Math.abs(days - MIXTURE_DAYS) <= MIXTURE_TOLERANCE_DAYS;
      const percent = (calculateMixedActivityFraction(MIXTURE, days) * 100).toFixed(1);
      return { ok, message: ok ? `${percent} % is left: the short-lived half has gone and only the iodine counts.` : `${percent} % is left on that day: ${days < MIXTURE_DAYS ? "wait longer" : "that is too long"}.` };
    },
    explain: (days) => [{ label: "Left on your day", value: `${(calculateMixedActivityFraction(MIXTURE, days) * 100).toFixed(1)} %` }, { label: "Each part", value: "halves with its own half-life" }],
  },
]);
