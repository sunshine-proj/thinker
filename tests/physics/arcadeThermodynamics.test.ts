import { describe, expect, it } from "vitest";
import { createRandom } from "../../src/game-engine/arcade/art/motion";
import { LATENT_HEAT_FUSION_WATER, STEFAN_BOLTZMANN_CONSTANT } from "../../src/physics/core";
import {
  calculateAirConvectionCoefficient,
  calculateDaySunshine,
  calculateGasKT,
  calculateIceHeatGain,
  calculateKTForHeight,
  calculateMaximumMixingEntropy,
  calculateMeltRate,
  calculateMixingEntropy,
  calculatePanHeatCapacity,
  calculatePanHeatLoss,
  calculatePanSteadyTemperature,
  calculatePistonBalanceHeight,
  calculatePopTemperature,
  calculateSteamPressure,
  createGas,
  sampleWallVelocity,
  stepHardDiskGas,
  stepKernel,
  stepPan,
  type GasBox,
  type KernelSpecification,
  type PanSpecification,
} from "../../src/physics/thermodynamics";

const PAN: PanSpecification = { name: "test", massKilograms: 0.5, specificHeat: 900, areaSquareMeters: 0.06, emissivity: 0.5 };
const KERNEL: KernelSpecification = { skinCapacity: 0.05, coreCapacity: 0.2, contactConductance: 0.05, airConductance: 0.006, innerConductance: 0.008, hullStrengthPa: 0.93e6, scorchCelsius: 250 };

describe("popcorn physics", () => {
  it("steam pressure follows Clausius–Clapeyron: 1 atm at 100 °C, about 1 MPa at 180 °C", () => {
    expect(calculateSteamPressure(100)).toBeCloseTo(101325, 6);
    // Steam tables: 1.0 MPa at 180 °C; the constant-latent-heat formula lands within 3 %.
    expect(calculateSteamPressure(180)).toBeGreaterThan(0.97e6);
    expect(calculateSteamPressure(180)).toBeLessThan(1.06e6);
    expect(calculateSteamPressure(150)).toBeLessThan(calculateSteamPressure(160));
  });

  it("a hull of 0.93 MPa bursts near the textbook 175–180 °C, and pop temperature inverts steam pressure", () => {
    const pop = calculatePopTemperature(0.93e6);
    expect(pop).toBeGreaterThan(172);
    expect(pop).toBeLessThan(182);
    expect(calculateSteamPressure(pop)).toBeCloseTo(0.93e6, 3);
    expect(calculatePopTemperature(1.1e6)).toBeGreaterThan(pop);
    expect(() => calculatePopTemperature(0)).toThrow(RangeError);
  });

  it("Q = m c ΔT: the pan's heat capacity and its first-second warming", () => {
    expect(calculatePanHeatCapacity(PAN)).toBe(450);
    // At room temperature there is no loss, so 450 W warms it 1 K in a second.
    expect(stepPan(PAN, 20, 450, 20, 10, 0, 1)).toBeCloseTo(21, 9);
    // Heat into kernels comes out of the pan.
    expect(stepPan(PAN, 20, 450, 20, 10, 45, 1)).toBeCloseTo(20.9, 9);
  });

  it("losses are convection plus Stefan–Boltzmann radiation, and the steady temperature balances them", () => {
    const loss = calculatePanHeatLoss(PAN, 220, 20, 12);
    const expected = 12 * 0.06 * 200 + 0.5 * STEFAN_BOLTZMANN_CONSTANT * 0.06 * (493.15 ** 4 - 293.15 ** 4);
    expect(loss).toBeCloseTo(expected, 9);
    const steady = calculatePanSteadyTemperature(PAN, 400, 20, 12);
    expect(calculatePanHeatLoss(PAN, steady, 20, 12)).toBeCloseTo(400, 6);
    expect(calculatePanSteadyTemperature(PAN, 0, 20, 12)).toBe(20);
    // A breeze carries heat away faster, so the same flame settles cooler.
    expect(calculatePanSteadyTemperature(PAN, 400, 20, 30)).toBeLessThan(steady);
  });

  it("a kernel on the pan heats skin first, then core, conserving heat; one on top warms slowly", () => {
    let kernel = { skin: 20, core: 20 };
    let taken = 0;
    for (let i = 0; i < 100; i += 1) {
      const next = stepKernel(KERNEL, kernel, { panCelsius: 220, airCelsius: 20, touching: true }, 0.1);
      taken += next.heatFromPanJoules;
      kernel = next;
    }
    expect(kernel.skin).toBeGreaterThan(kernel.core);
    expect(kernel.skin).toBeLessThan(220);
    expect(taken).toBeCloseTo(KERNEL.skinCapacity * (kernel.skin - 20) + KERNEL.coreCapacity * (kernel.core - 20), 6);
    let top = { skin: 20, core: 20 };
    for (let i = 0; i < 100; i += 1) top = stepKernel(KERNEL, top, { panCelsius: 220, airCelsius: 20, touching: false }, 0.1);
    expect(top.core).toBeLessThan(kernel.core);
    // Air in the pan is taken halfway between pan and room, so a kernel on top can never pop.
    expect(top.core).toBeLessThan(120);
  });
});

describe("melting-ice physics", () => {
  it("McAdams convection and the clear-day sunshine arc", () => {
    expect(calculateAirConvectionCoefficient(0)).toBe(5.7);
    expect(calculateAirConvectionCoefficient(5)).toBeCloseTo(24.7, 9);
    expect(calculateDaySunshine(800, 0.5)).toBe(800);
    expect(calculateDaySunshine(800, 0)).toBe(0);
    expect(calculateDaySunshine(800, 1.2)).toBe(0);
    expect(calculateDaySunshine(800, 1 / 6)).toBeCloseTo(400, 9);
  });

  it("each route adds up, shades and insulation cut their own route only", () => {
    const base = { irradiance: 800, shade: 0, absorptivity: 0.45, sunlitArea: 3, airCelsius: 10, airSpeed: 4, airArea: 6, groundCelsius: 10, floorConductivity: 1, floorThickness: 0.1, floorArea: 2 };
    const heat = calculateIceHeatGain(base);
    expect(heat.sun).toBeCloseTo(0.45 * 800 * 3, 9);
    expect(heat.air).toBeCloseTo((5.7 + 3.8 * 4) * 6 * 10, 9);
    expect(heat.ground).toBeCloseTo((1 * 2 * 10) / 0.1, 9);
    expect(heat.total).toBeCloseTo(heat.sun + heat.air + heat.ground, 9);
    const shaded = calculateIceHeatGain({ ...base, shade: 0.9 });
    expect(shaded.sun).toBeCloseTo(heat.sun * 0.1, 9);
    expect(shaded.air).toBe(heat.air);
    // Air colder than the ice takes heat away.
    expect(calculateIceHeatGain({ ...base, airCelsius: -5 }).air).toBeLessThan(0);
    expect(() => calculateIceHeatGain({ ...base, shade: 1.5 })).toThrow(RangeError);
  });

  it("melting: 334 kJ melts a kilogram, and a net loss melts nothing", () => {
    expect(calculateMeltRate(LATENT_HEAT_FUSION_WATER)).toBeCloseTo(1, 12);
    expect(calculateMeltRate(-500)).toBe(0);
  });
});

describe("hard-disk gas physics", () => {
  const box: GasBox = { width: 8, height: 5, radius: 0.16, mass: 1, floorKT: null, partition: null };

  it("elastic walls and collisions conserve energy and keep molecules inside", () => {
    const random = createRandom(4);
    let molecules = createGas(30, { left: 0.2, right: 7.8, bottom: 0.2, top: 4.8 }, 2, 1, random);
    const before = calculateGasKT(molecules, 1);
    for (let i = 0; i < 1200; i += 1) molecules = stepHardDiskGas(molecules, box, null, 1 / 120, random).molecules;
    expect(calculateGasKT(molecules, 1)).toBeCloseTo(before, 9);
    expect(molecules.every((m) => m.x >= 0 && m.x <= 8 && m.y >= 0 && m.y <= 5)).toBe(true);
  });

  it("a thermal floor brings the gas to its temperature; wall speeds follow the flux-weighted Maxwell law", () => {
    const random = createRandom(9);
    let molecules = createGas(30, { left: 0.2, right: 7.8, bottom: 0.2, top: 4.8 }, 1, 1, random);
    let sum = 0;
    let samples = 0;
    for (let i = 0; i < 120 * 40; i += 1) {
      molecules = stepHardDiskGas(molecules, { ...box, floorKT: 4 }, null, 1 / 120, random).molecules;
      if (i > 120 * 20) {
        sum += calculateGasKT(molecules, 1);
        samples += 1;
      }
    }
    expect(sum / samples).toBeGreaterThan(3.5);
    expect(sum / samples).toBeLessThan(4.5);
    // Mean of the normal speed leaving a thermal wall: σ √(π/2).
    let normal = 0;
    for (let i = 0; i < 20000; i += 1) normal += sampleWallVelocity(4, 1, random).normal;
    expect(normal / 20000).toBeCloseTo(2 * Math.sqrt(Math.PI / 2), 1);
  });

  it("the piston settles near h = N k T / (M g), a little higher because the disks take up room", () => {
    expect(calculatePistonBalanceHeight(30, 2, 15, 2)).toBe(2);
    expect(calculateKTForHeight(30, 2, 15, 2)).toBe(2);
    const random = createRandom(1);
    let molecules = createGas(40, { left: 0.2, right: 7.8, bottom: 0.2, top: 4 }, 4, 1, random);
    let piston = { y: 4.5, v: 0, mass: 20, gravity: 2, minY: 1, maxY: 30 };
    let sum = 0;
    let samples = 0;
    for (let i = 0; i < 120 * 50; i += 1) {
      const step = stepHardDiskGas(molecules, { ...box, height: 30, floorKT: 4 }, piston, 1 / 120, random);
      molecules = step.molecules;
      piston = step.piston!;
      if (i > 120 * 15) {
        sum += piston.y;
        samples += 1;
      }
    }
    const ideal = calculatePistonBalanceHeight(40, 4, 20, 2);
    expect(sum / samples).toBeGreaterThan(ideal);
    expect(sum / samples).toBeLessThan(1.4 * ideal);
  });

  it("a shut door keeps the halves apart; an open door lets molecules through", () => {
    const random = createRandom(2);
    const start = createGas(20, { left: 0.2, right: 3.8, bottom: 0.2, top: 4.8 }, 2, 1, random);
    let shut = start;
    let open = start;
    let crossings = 0;
    for (let i = 0; i < 120 * 10; i += 1) {
      shut = stepHardDiskGas(shut, { ...box, partition: { x: 4, gapLow: 1.5, gapHigh: 3.5, open: false } }, null, 1 / 120, random).molecules;
      const step = stepHardDiskGas(open, { ...box, partition: { x: 4, gapLow: 1.5, gapHigh: 3.5, open: true } }, null, 1 / 120, random);
      open = step.molecules;
      crossings += step.crossings.length;
    }
    expect(shut.every((m) => m.x < 4)).toBe(true);
    expect(open.some((m) => m.x > 4)).toBe(true);
    expect(crossings).toBeGreaterThan(0);
  });

  it("mixing entropy is zero when sorted and largest when each colour is split evenly", () => {
    expect(calculateMixingEntropy([10, 0], [10, 10])).toBe(0);
    const maximum = calculateMaximumMixingEntropy([10, 10]);
    expect(maximum).toBeCloseTo(2 * Math.log(252), 9);
    expect(calculateMixingEntropy([6, 4], [10, 10])).toBeLessThan(maximum);
  });
});
