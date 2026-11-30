import {
  ATMOSPHERIC_PRESSURE,
  LATENT_HEAT_VAPORIZATION_WATER,
  MOLAR_GAS_CONSTANT,
  WATER_MOLAR_MASS,
  assertFiniteNumber,
  assertNonNegative,
  assertPositive,
  celsiusToKelvin,
  kelvinToCelsius,
} from "../core";
import { calculateConvectionPower, calculateRadiationPower } from "./heatModes";

/**
 * Popping corn in a pan on a stove.
 *
 * Pan: one lumped body of heat capacity C = m c, heated by the flame and losing heat to the air by convection and
 * radiation: C dT/dt = P_flame − h A (T − T_air) − ε σ A (T⁴ − T_air⁴) − Σ heat into kernels. The temperature it
 * settles at for a given flame is where the losses equal the flame's power.
 *
 * Kernel: two lumped nodes, an outer skin and the starchy core with the water inside. The skin touches the pan
 * (contact conductance G_contact) or, for kernels resting on other kernels, only the hot air in the pan (G_air);
 * heat then flows inwards through G_inner. The core's water turns to steam whose pressure follows the
 * Clausius–Clapeyron relation p = p₀ exp(−(L M / R)(1/T − 1/T₀)) from the boiling point at 1 atm. The hull bursts
 * when that pressure beats its strength (about 0.93 MPa, reached near 177 °C). A skin hotter than the scorch
 * temperature burns.
 *
 * Units: kelvin differences, degrees Celsius for temperatures, joules, watts, pascals, seconds.
 *
 * Limitations: one uniform pan temperature, constant heat capacities and conductances, latent heat taken as
 * constant, no steam escaping before the pop, and the scorch threshold is a simple stand-in for the browning
 * chemistry of the hull.
 */

export interface PanSpecification {
  readonly name: string;
  readonly massKilograms: number;
  /** J/(kg·K). */
  readonly specificHeat: number;
  /** Area exchanging heat with the air, m². */
  readonly areaSquareMeters: number;
  readonly emissivity: number;
}

export interface KernelSpecification {
  /** Heat capacity of the hull, J/K. */
  readonly skinCapacity: number;
  /** Heat capacity of the starch and water inside, J/K. */
  readonly coreCapacity: number;
  /** Pan to skin when the kernel touches the pan, W/K. */
  readonly contactConductance: number;
  /** Hot air to skin for a kernel lying on other kernels, W/K. */
  readonly airConductance: number;
  /** Skin to core, W/K. */
  readonly innerConductance: number;
  /** Pressure the hull withstands, Pa. */
  readonly hullStrengthPa: number;
  /** A skin hotter than this scorches, °C. */
  readonly scorchCelsius: number;
}

export interface KernelTemperatures {
  readonly skin: number;
  readonly core: number;
}

/** The temperature a kernel's core must reach to pop with the given hull strength. */
export const BOILING_POINT_CELSIUS = 100;

function assertPan(pan: PanSpecification): void {
  assertPositive(pan.massKilograms, "pan mass");
  assertPositive(pan.specificHeat, "pan specific heat");
  assertPositive(pan.areaSquareMeters, "pan area");
  if (!(pan.emissivity > 0 && pan.emissivity <= 1)) throw new RangeError("The emissivity must be in (0, 1].");
}

/** Heat capacity C = m c of the pan, J/K. */
export function calculatePanHeatCapacity(pan: PanSpecification): number {
  assertPan(pan);
  return pan.massKilograms * pan.specificHeat;
}

/** Heat the pan loses to the air by convection and radiation, W. */
export function calculatePanHeatLoss(pan: PanSpecification, panCelsius: number, airCelsius: number, convectionCoefficient: number): number {
  assertPan(pan);
  assertFiniteNumber(panCelsius, "panCelsius");
  return (
    calculateConvectionPower(convectionCoefficient, pan.areaSquareMeters, panCelsius, airCelsius) +
    calculateRadiationPower(pan.emissivity, pan.areaSquareMeters, panCelsius, airCelsius)
  );
}

/** The temperature the pan settles at when the flame gives it `powerWatts` (losses = power), °C. */
export function calculatePanSteadyTemperature(pan: PanSpecification, powerWatts: number, airCelsius: number, convectionCoefficient: number): number {
  assertNonNegative(powerWatts, "powerWatts");
  if (powerWatts === 0) return airCelsius;
  let low = airCelsius;
  let high = airCelsius + 1;
  while (calculatePanHeatLoss(pan, high, airCelsius, convectionCoefficient) < powerWatts) high = airCelsius + 2 * (high - airCelsius);
  for (let i = 0; i < 60; i += 1) {
    const middle = (low + high) / 2;
    if (calculatePanHeatLoss(pan, middle, airCelsius, convectionCoefficient) < powerWatts) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Saturated steam pressure at a temperature (Clausius–Clapeyron from 100 °C at 1 atm), Pa. */
export function calculateSteamPressure(celsius: number): number {
  const kelvin = celsiusToKelvin(celsius);
  assertPositive(kelvin, "temperature (K)");
  const slope = (LATENT_HEAT_VAPORIZATION_WATER * WATER_MOLAR_MASS) / MOLAR_GAS_CONSTANT;
  return ATMOSPHERIC_PRESSURE * Math.exp(-slope * (1 / kelvin - 1 / celsiusToKelvin(BOILING_POINT_CELSIUS)));
}

/** The core temperature at which the steam pressure reaches the hull strength, °C. */
export function calculatePopTemperature(hullStrengthPa: number): number {
  assertPositive(hullStrengthPa, "hullStrengthPa");
  const slope = (LATENT_HEAT_VAPORIZATION_WATER * WATER_MOLAR_MASS) / MOLAR_GAS_CONSTANT;
  const inverse = 1 / celsiusToKelvin(BOILING_POINT_CELSIUS) - Math.log(hullStrengthPa / ATMOSPHERIC_PRESSURE) / slope;
  return kelvinToCelsius(1 / inverse);
}

/**
 * Advances one kernel by `dt` seconds next to a pan at `panCelsius`. A touching kernel exchanges heat with the
 * pan; a kernel on top exchanges heat with the air in the pan, taken as halfway between pan and room. Returns the
 * new temperatures and the heat taken from the pan, J. Explicit Euler with sub-steps short enough to be stable.
 */
export function stepKernel(
  kernel: KernelSpecification,
  temperatures: KernelTemperatures,
  surroundings: { readonly panCelsius: number; readonly airCelsius: number; readonly touching: boolean },
  dt: number,
): KernelTemperatures & { readonly heatFromPanJoules: number } {
  assertNonNegative(dt, "dt");
  assertPositive(kernel.skinCapacity, "skinCapacity");
  assertPositive(kernel.coreCapacity, "coreCapacity");
  const outer = surroundings.touching ? kernel.contactConductance : kernel.airConductance;
  const outside = surroundings.touching ? surroundings.panCelsius : (surroundings.panCelsius + surroundings.airCelsius) / 2;
  const fastest = (outer + kernel.innerConductance) / kernel.skinCapacity;
  const steps = Math.max(1, Math.ceil((dt * fastest) / 0.2));
  const h = dt / steps;
  let { skin, core } = temperatures;
  let heatFromPan = 0;
  for (let i = 0; i < steps; i += 1) {
    const inward = outer * (outside - skin);
    const inner = kernel.innerConductance * (skin - core);
    skin += ((inward - inner) * h) / kernel.skinCapacity;
    core += (inner * h) / kernel.coreCapacity;
    if (surroundings.touching) heatFromPan += inward * h;
  }
  return { skin, core, heatFromPanJoules: heatFromPan };
}

/** Advances the pan temperature by `dt` seconds (C dT = (P − losses) dt − heat into kernels), °C. */
export function stepPan(
  pan: PanSpecification,
  panCelsius: number,
  flameWatts: number,
  airCelsius: number,
  convectionCoefficient: number,
  heatToKernelsJoules: number,
  dt: number,
): number {
  assertNonNegative(flameWatts, "flameWatts");
  assertNonNegative(dt, "dt");
  const capacity = calculatePanHeatCapacity(pan);
  const loss = calculatePanHeatLoss(pan, panCelsius, airCelsius, convectionCoefficient);
  return panCelsius + ((flameWatts - loss) * dt - heatToKernelsJoules) / capacity;
}
