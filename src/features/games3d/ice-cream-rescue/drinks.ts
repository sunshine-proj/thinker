import { solveIceWaterMixture, type MixtureResult } from "../../../physics/thermodynamics";

/**
 * The drinks stall at the end of the road: the three flasks of the Ice Melting Challenge that Ice Cream Rescue took in
 * (ROADMAP task 289). Ice and water in an insulated flask; the energy balance decides where it settles.
 */
export type DrinkGoal =
  | { readonly kind: "temperature"; readonly targetCelsius: number; readonly toleranceKelvin: number }
  | { readonly kind: "ice-left"; readonly targetGrams: number; readonly toleranceGrams: number };

export interface Drink {
  readonly title: string;
  readonly goal: string;
  readonly waterKilograms: number;
  readonly iceCelsius: number;
  /** What the player sets: grams of ice, or the temperature of the water. */
  readonly control: { readonly kind: "ice" | "water"; readonly minimum: number; readonly maximum: number; readonly start: number; readonly coarse: number; readonly fine: number };
  readonly iceGrams: number;
  readonly waterCelsius: number;
  readonly target: DrinkGoal;
}

export const DRINKS: readonly Drink[] = Object.freeze([
  {
    title: "Cool a drink",
    goal: "Cool a 300 g drink from 25 °C to 10 °C with ice from the −10 °C freezer. All the ice must melt.",
    waterKilograms: 0.3, waterCelsius: 25, iceGrams: 0, iceCelsius: -10,
    control: { kind: "ice", minimum: 0, maximum: 150, start: 10, coarse: 10, fine: 1 },
    target: { kind: "temperature", targetCelsius: 10, toleranceKelvin: 0.5 },
  },
  {
    title: "Make a slush",
    goal: "500 g of water at 20 °C: add enough −10 °C ice that exactly 100 g (± 10 g) is left floating.",
    waterKilograms: 0.5, waterCelsius: 20, iceGrams: 0, iceCelsius: -10,
    control: { kind: "ice", minimum: 0, maximum: 500, start: 100, coarse: 50, fine: 5 },
    target: { kind: "ice-left", targetGrams: 100, toleranceGrams: 10 },
  },
  {
    title: "The hot water bath",
    goal: "250 g of ice at −20 °C goes into 400 g of water. How hot must the water start so it all melts and ends at 15 °C?",
    waterKilograms: 0.4, waterCelsius: 50, iceGrams: 250, iceCelsius: -20,
    control: { kind: "water", minimum: 30, maximum: 95, start: 50, coarse: 5, fine: 0.5 },
    target: { kind: "temperature", targetCelsius: 15, toleranceKelvin: 0.5 },
  },
]);

export function mixDrink(drink: Drink, setting: number): MixtureResult {
  return solveIceWaterMixture({
    iceMassKilograms: (drink.control.kind === "ice" ? setting : drink.iceGrams) / 1000,
    iceTemperatureCelsius: drink.iceCelsius,
    waterMassKilograms: drink.waterKilograms,
    waterTemperatureCelsius: drink.control.kind === "water" ? setting : drink.waterCelsius,
  });
}

export function judgeDrink(drink: Drink, setting: number): { readonly success: boolean; readonly accuracy: number; readonly message: string } {
  const mixture = mixDrink(drink, setting);
  const iceLeft = mixture.iceMassKilograms * 1000;
  const final = mixture.finalTemperatureCelsius;
  const { target } = drink;
  if (target.kind === "temperature") {
    const error = Math.abs(final - target.targetCelsius);
    const success = mixture.phase === "liquid" && error <= target.toleranceKelvin;
    const message =
      mixture.phase !== "liquid"
        ? `Not all the ice melted: it settles at ${final.toFixed(1)} °C with ${iceLeft.toFixed(0)} g of ice left.`
        : success
          ? `All the ice melted and the flask settled at ${final.toFixed(1)} °C.`
          : `It settled at ${final.toFixed(1)} °C: ${final > target.targetCelsius ? "too warm" : "too cold"}.`;
    return { success, accuracy: success ? 1 - error / target.toleranceKelvin : 0, message };
  }
  const error = Math.abs(iceLeft - target.targetGrams);
  const success = mixture.phase === "ice-and-water" && error <= target.toleranceGrams;
  const message =
    mixture.phase === "liquid"
      ? `All the ice melted and the flask reached ${final.toFixed(1)} °C: too little ice for a slush.`
      : success
        ? `A perfect slush: 0 °C with ${iceLeft.toFixed(0)} g of ice left.`
        : `0 °C with ${iceLeft.toFixed(0)} g of ice left: ${iceLeft > target.targetGrams ? "too much ice" : "too little ice"}.`;
  return { success, accuracy: success ? 1 - error / target.toleranceGrams : 0, message };
}
