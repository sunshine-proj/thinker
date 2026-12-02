import { describe, expect, it } from "vitest";
import { AIR_ADIABATIC_INDEX, ATMOSPHERIC_PRESSURE, FRESH_WATER_DENSITY, STANDARD_GRAVITY } from "../../src/physics/core";
import {
  DIAMOND_KITE,
  SODA_BOTTLE_ROCKET,
  calculateAirPressure,
  calculateJetHeightAt,
  calculateJetReach,
  calculateJetRise,
  calculateJetSpeed,
  calculateKiteCoefficients,
  calculateKiteEquilibrium,
  calculateKiteEquilibriumTension,
  calculateKiteForces,
  calculateLiftSlope,
  calculatePumpedPressure,
  calculateStallAngle,
  calculateStokesFallDistance,
  calculateStokesFallTime,
  calculateStokesTerminalSpeed,
  calculateStokesTimeConstant,
  calculateStrokesForPressure,
  calculateWaterThrust,
  createWaterRocket,
  simulateWaterRocket,
  stepKite,
  stepWaterRocket,
  waterRocketMass,
  type WaterRocketLaunch,
} from "../../src/physics/fluids";

const DEG = Math.PI / 180;
const rocket = SODA_BOTTLE_ROCKET;
const launch = (fill: number, gauge: number, angleDegrees = 45): WaterRocketLaunch => ({ waterVolume: fill * rocket.bottleVolume, pressure: ATMOSPHERIC_PRESSURE + gauge, angle: angleDegrees * DEG });

describe("water rocket", () => {
  it("pumping squeezes outside air into the bottle (isothermal)", () => {
    // 1 L of air plus 1 L pumped in: twice the air in the same space, twice the pressure.
    expect(calculatePumpedPressure(0.001, 0.0005, 2)).toBeCloseTo(2 * ATMOSPHERIC_PRESSURE, 6);
    expect(calculatePumpedPressure(0.001, 0.0005, 0)).toBe(ATMOSPHERIC_PRESSURE);
    expect(calculateStrokesForPressure(0.001, 0.0005, 2 * ATMOSPHERIC_PRESSURE)).toBe(2);
    expect(calculateStrokesForPressure(0.001, 0.0005, 2.1 * ATMOSPHERIC_PRESSURE)).toBe(3);
    expect(() => calculatePumpedPressure(0, 0.0005, 1)).toThrow(RangeError);
    expect(() => calculatePumpedPressure(0.001, 0.0005, -1)).toThrow(RangeError);
  });

  it("the air expands adiabatically and the thrust is 2 A ΔP", () => {
    const start = launch(0.5, 300_000);
    // Air grows from 1 L to 1.5 L.
    expect(calculateAirPressure(start, rocket, 0.0015)).toBeCloseTo(start.pressure * (1 / 1.5) ** AIR_ADIABATIC_INDEX, 6);
    const area = (Math.PI * rocket.nozzleDiameter ** 2) / 4;
    expect(calculateWaterThrust(rocket, 300_000)).toBeCloseTo(2 * area * 300_000, 9);
    expect(calculateWaterThrust(rocket, -10)).toBe(0);
  });

  it("starts with thrust/mass − g along the rail", () => {
    const start = launch(0.3, 300_000, 90);
    const state = createWaterRocket(rocket, start);
    const mass = waterRocketMass(rocket, state);
    expect(mass).toBeCloseTo(rocket.dryMass + FRESH_WATER_DENSITY * 0.3 * rocket.bottleVolume, 9);
    const dt = 1e-6;
    const next = stepWaterRocket(rocket, start, state, dt);
    const expected = calculateWaterThrust(rocket, 300_000) / mass - STANDARD_GRAVITY;
    expect(next.vy / dt).toBeCloseTo(expected, 0);
    expect(Math.abs(next.vx)).toBeLessThan(1e-9);
  });

  it("no water or no pressure means no flight", () => {
    expect(createWaterRocket(rocket, launch(0, 300_000)).phase).toBe("landed");
    expect(createWaterRocket(rocket, launch(0.3, 0)).phase).toBe("landed");
    expect(simulateWaterRocket(rocket, launch(0, 300_000)).range).toBe(0);
    expect(() => createWaterRocket(rocket, launch(1, 300_000))).toThrow(RangeError);
  });

  it("too much water: the air runs out of push and leaves water behind", () => {
    const full = simulateWaterRocket(rocket, launch(0.85, 300_000));
    // Adiabatic expansion back to 1 atm: V_end = V₀ (P₀/P_atm)^(1/γ).
    const air0 = 0.15 * rocket.bottleVolume;
    const airEnd = air0 * ((ATMOSPHERIC_PRESSURE + 300_000) / ATMOSPHERIC_PRESSURE) ** (1 / AIR_ADIABATIC_INDEX);
    expect(full.leftoverWater).toBeCloseTo(rocket.bottleVolume - airEnd, 5);
    expect(simulateWaterRocket(rocket, launch(0.3, 300_000)).leftoverWater).toBe(0);
  });

  it("has a best fill in between, about a third full", () => {
    const ranges = [0.1, 0.2, 0.3, 0.35, 0.4, 0.5, 0.7, 0.85].map((fill) => simulateWaterRocket(rocket, launch(fill, 400_000)).range);
    const best = ranges.indexOf(Math.max(...ranges));
    expect([2, 3, 4]).toContain(best);
    expect(ranges[0]).toBeLessThan(ranges[best]! * 0.8);
    expect(ranges[7]).toBeLessThan(ranges[best]! * 0.3);
    // Realistic for a 2 L bottle at 4 bar: tens of metres, not hundreds.
    expect(ranges[best]).toBeGreaterThan(40);
    expect(ranges[best]).toBeLessThan(100);
  });

  it("more pressure flies further, and 45° beats very steep or flat", () => {
    const at = (gauge: number, angle = 45) => simulateWaterRocket(rocket, launch(0.35, gauge, angle)).range;
    expect(at(200_000)).toBeLessThan(at(300_000));
    expect(at(300_000)).toBeLessThan(at(400_000));
    expect(at(300_000, 80)).toBeLessThan(at(300_000));
    expect(at(300_000, 20)).toBeLessThan(at(300_000));
  });

  it("converges: halving the step changes the range by under 0.5 %", () => {
    const start = launch(0.35, 300_000);
    const fly = (water: number, coast: number) => {
      let state = createWaterRocket(rocket, start);
      while (state.phase !== "landed") state = stepWaterRocket(rocket, start, state, state.phase === "water" ? water : coast);
      return state.x;
    };
    const coarse = fly(4e-4, 4e-3);
    const fine = fly(1e-4, 1e-3);
    expect(Math.abs(coarse - fine) / fine).toBeLessThan(0.005);
  });
});

describe("fountains: Torricelli's law", () => {
  it("v = √(2 g h), slowed by pipe losses", () => {
    expect(calculateJetSpeed(5)).toBeCloseTo(Math.sqrt(2 * STANDARD_GRAVITY * 5), 12);
    expect(calculateJetSpeed(5, 1)).toBeCloseTo(Math.sqrt(STANDARD_GRAVITY * 5), 12);
    expect(calculateJetSpeed(0)).toBe(0);
    expect(calculateJetSpeed(-2)).toBe(0);
    expect(() => calculateJetSpeed(3, -1)).toThrow(RangeError);
  });

  it("a perfect jet climbs back to the tank's level; a K = 1 pipe halves it", () => {
    expect(calculateJetRise(4)).toBeCloseTo(4, 12);
    expect(calculateJetRise(4, 1)).toBeCloseTo(2, 12);
  });

  it("a 45° jet lands twice the head away on level ground, and the path is a parabola", () => {
    const v = calculateJetSpeed(3);
    expect(calculateJetReach(v, 45 * DEG, 0)).toBeCloseTo(6, 9);
    const reach = calculateJetReach(v, 45 * DEG, 2) as number;
    expect(reach).toBeGreaterThan(6);
    expect(calculateJetHeightAt(v, 45 * DEG, reach)).toBeCloseTo(-2, 9);
    // Never gets 10 m above the nozzle.
    expect(calculateJetReach(v, 45 * DEG, -10)).toBeNull();
  });
});

describe("kite on a line", () => {
  const kite = DIAMOND_KITE;

  it("lift grows with angle up to the stall, then drops", () => {
    const stall = calculateStallAngle(kite);
    expect(stall).toBeCloseTo(kite.maxLiftCoefficient / calculateLiftSlope(kite.aspectRatio), 12);
    expect(stall / DEG).toBeGreaterThan(20);
    expect(stall / DEG).toBeLessThan(30);
    const before = calculateKiteCoefficients(kite, stall - 0.01);
    const after = calculateKiteCoefficients(kite, stall + 0.01);
    expect(before.stalled).toBe(false);
    expect(after.stalled).toBe(true);
    expect(after.lift).toBeLessThan(before.lift);
    expect(after.drag).toBeGreaterThan(before.drag);
    const negative = calculateKiteCoefficients(kite, -10 * DEG);
    expect(negative.lift).toBeCloseTo(-calculateKiteCoefficients(kite, 10 * DEG).lift, 12);
  });

  it("settles where tan φ = (L − m g) / D, and the force along the circle vanishes there", () => {
    const tilt = 60 * DEG;
    const wind = 6;
    const phi = calculateKiteEquilibrium(kite, tilt, wind) as number;
    expect(phi).toBeGreaterThan(30 * DEG);
    const forces = calculateKiteForces(kite, { elevation: phi, rate: 0 }, tilt, wind);
    expect(Math.abs(forces.along)).toBeLessThan(1e-6);
    expect(forces.angleOfAttack).toBeCloseTo(tilt - phi, 12);
    expect(Math.tan(phi)).toBeCloseTo((forces.lift - kite.mass * STANDARD_GRAVITY) / forces.drag, 6);
    // At rest the line takes the whole of the other forces: T = √(D² + (L − m g)²).
    const weight = kite.mass * STANDARD_GRAVITY;
    expect(forces.tension).toBeCloseTo(Math.hypot(forces.drag, forces.lift - weight), 6);
    expect(calculateKiteEquilibriumTension(kite, tilt, wind)).toBeCloseTo(forces.tension, 9);
  });

  it("is stable: nudged up or down it returns", () => {
    const tilt = 60 * DEG;
    const phi = calculateKiteEquilibrium(kite, tilt, 6) as number;
    for (const nudge of [-8 * DEG, 8 * DEG]) {
      let state = { elevation: phi + nudge, rate: 0 };
      for (let i = 0; i < 240 * 20; i += 1) state = stepKite(kite, state, tilt, 6, 1 / 240);
      expect(Math.abs(state.elevation - phi)).toBeLessThan(0.5 * DEG);
    }
  });

  it("a climbing kite meets the air at a smaller angle (what keeps a single-line kite steady)", () => {
    const resting = calculateKiteForces(kite, { elevation: 40 * DEG, rate: 0 }, 60 * DEG, 6);
    const climbing = calculateKiteForces(kite, { elevation: 40 * DEG, rate: 0.2 }, 60 * DEG, 6);
    expect(climbing.angleOfAttack).toBeLessThan(resting.angleOfAttack);
  });

  it("more tilt flies higher, stronger wind pulls harder, and too little wind brings it down", () => {
    const at = (tiltDegrees: number, wind: number) => calculateKiteEquilibrium(kite, tiltDegrees * DEG, wind) as number;
    expect(at(40, 6)).toBeLessThan(at(60, 6));
    expect(at(60, 6)).toBeLessThan(at(75, 6));
    expect(calculateKiteEquilibriumTension(kite, 70 * DEG, 10)!).toBeGreaterThan(calculateKiteEquilibriumTension(kite, 70 * DEG, 5)!);
    expect(calculateKiteEquilibrium(kite, 60 * DEG, 1.5)).toBeNull();
    // Tilted far past the stall, it can only hang low on the stalled branch.
    expect(at(95, 6)).toBeLessThan(25 * DEG);
  });
});

describe("Stokes fall from rest", () => {
  const steel = 7850;
  const glycerol = { density: 1261, viscosity: 1.41 };
  const r = 0.002;

  it("reaches terminal speed after a few time constants", () => {
    const vt = calculateStokesTerminalSpeed(steel, glycerol.density, r, glycerol.viscosity);
    const tau = calculateStokesTimeConstant(steel, glycerol.density, r, glycerol.viscosity);
    expect(tau).toBeCloseTo((2 * r * r * (steel + glycerol.density / 2)) / (9 * glycerol.viscosity), 15);
    expect(tau).toBeLessThan(0.01);
    expect(calculateStokesFallDistance(vt, tau, 0)).toBe(0);
    // Long after the start, the marble is τ·v_t behind a steady faller.
    expect(calculateStokesFallDistance(vt, tau, 10)).toBeCloseTo(vt * (10 - tau), 9);
    // Early on it falls like a dropped stone: ½ (v_t/τ) t².
    const t = tau / 100;
    expect(calculateStokesFallDistance(vt, tau, t) / (0.5 * (vt / tau) * t * t)).toBeCloseTo(1, 2);
  });

  it("the fall time inverts the distance, and floaters never arrive", () => {
    const vt = calculateStokesTerminalSpeed(steel, glycerol.density, r, glycerol.viscosity);
    const tau = calculateStokesTimeConstant(steel, glycerol.density, r, glycerol.viscosity);
    const time = calculateStokesFallTime(vt, tau, 0.2);
    expect(calculateStokesFallDistance(vt, tau, time)).toBeCloseTo(0.2, 12);
    expect(time).toBeCloseTo(0.2 / vt + tau, 6);
    expect(calculateStokesFallTime(-0.01, tau, 0.2)).toBe(Number.POSITIVE_INFINITY);
    expect(() => calculateStokesFallTime(vt, tau, 0)).toThrow(RangeError);
  });
});
