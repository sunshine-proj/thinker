import { SPECIFIC_HEAT_WATER } from "../../../physics/core";
import { calculateCollectedPower, calculateDishArea, calculateHeatingTime, calculateSteadyPotTemperature } from "../../../physics/thermodynamics";

/**
 * The camp's solar cooker: the three meals of the Solar Cooker game that Penguin Igloo Builder took into its thermal
 * building (ROADMAP task 289).
 */
export type MealKind = "time" | "alignment" | "bake";

export interface Meal {
  readonly kind: MealKind;
  readonly title: string;
  readonly goal: string;
  readonly waterKilograms: number;
  /** What the player shapes: the dish's diameter, its tilt and the pot's loss coefficient; null keeps it fixed. */
  readonly diameter: readonly [number, number] | null;
  readonly tilt: boolean;
  readonly lagging: boolean;
  readonly start: Cooker;
}

export interface Cooker {
  readonly diameter: number;
  readonly tilt: number;
  /** The pot's loss coefficient h, W/(m²·K): smaller is better wrapped. */
  readonly loss: number;
}

export const IRRADIANCE = 1000;
export const REFLECTIVITY = 0.85;
export const AMBIENT = 25;
export const SUN_ELEVATION = 35;
export const POT_AREA = 0.3;
const BOIL_RISE = 80;
/** The pot wraps on offer, from bare metal to thick wool. */
export const WRAPS = Object.freeze([40, 30, 20, 14, 10, 7, 5]);

export const MEALS: readonly Meal[] = Object.freeze([
  { kind: "time", title: "Boil a litre", goal: "Shape the dish so 1 kg of water boils in 20 to 40 minutes.", waterKilograms: 1, diameter: [0.3, 2], tilt: false, lagging: false, start: { diameter: 0.4, tilt: SUN_ELEVATION, loss: 20 } },
  { kind: "alignment", title: "Track the sun", goal: "Tilt the 1 m dish to face the sun well enough to boil 2 kg of water in 17.2 minutes or less.", waterKilograms: 2, diameter: null, tilt: true, lagging: false, start: { diameter: 1, tilt: 70, loss: 20 } },
  { kind: "bake", title: "Bake a cake", goal: "Pick a dish and a pot wrap so the oven settles between 110 °C and 130 °C.", waterKilograms: 0, diameter: [0.4, 1.5], tilt: false, lagging: true, start: { diameter: 0.5, tilt: SUN_ELEVATION, loss: 30 } },
]);

export function runCooker(meal: Meal, cooker: Cooker) {
  const misalignment = meal.kind === "alignment" ? Math.abs(cooker.tilt - SUN_ELEVATION) : 0;
  const powerWatts = calculateCollectedPower(IRRADIANCE, calculateDishArea(cooker.diameter), REFLECTIVITY, misalignment);
  if (meal.kind === "bake") {
    const steady = calculateSteadyPotTemperature(powerWatts, cooker.loss, POT_AREA, AMBIENT);
    const success = steady >= 110 && steady <= 130;
    return {
      success, powerWatts, minutes: null, steadyCelsius: steady,
      accuracy: success ? 1 - Math.abs(steady - 120) / 10 : 0,
      message: success ? `The pot settles at ${steady.toFixed(0)} °C, ideal for baking.` : `The pot settles at ${steady.toFixed(0)} °C, ${steady < 110 ? "too cool: collect more power or lose less heat" : "too hot: collect less power or lose more heat"}.`,
    };
  }
  const seconds = calculateHeatingTime(meal.waterKilograms * SPECIFIC_HEAT_WATER * BOIL_RISE, powerWatts);
  const minutes = seconds === null ? null : seconds / 60;
  const success = minutes !== null && (meal.kind === "time" ? minutes >= 20 && minutes <= 40 : minutes <= 17.2);
  const accuracy = !success ? 0 : meal.kind === "time" ? 1 - Math.abs(minutes - 30) / 10 : Math.min(1, (17.2 - minutes) / 0.5 + 0.5);
  const message =
    minutes === null
      ? "No sunlight reaches the pot."
      : meal.kind === "time"
        ? success ? `The water boils in ${minutes.toFixed(1)} minutes.` : minutes > 40 ? `${minutes.toFixed(0)} minutes is too slow: a bigger dish collects more power.` : `${minutes.toFixed(0)} minutes is faster than needed: a smaller dish would do.`
        : success ? `Boiling in ${minutes.toFixed(1)} minutes with the dish ${misalignment.toFixed(0)}° off the sun.` : `Boiling takes ${minutes.toFixed(1)} minutes: the dish is ${misalignment.toFixed(0)}° off the sun.`;
  return { success, powerWatts, minutes, steadyCelsius: null, accuracy: Math.max(0, Math.min(1, accuracy)), message };
}
