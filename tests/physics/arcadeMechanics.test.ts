import { describe, expect, it } from "vitest";
import { STANDARD_GRAVITY } from "../../src/physics/core";
import {
  calculateCentreOfMass,
  calculateCentripetalForce,
  calculateCordAngularAcceleration,
  calculateLiftSpeed,
  calculatePendulumPeriod,
  calculatePulleyEffort,
  calculatePulleyWork,
  calculateRopePulled,
  calculateSleepingSpin,
  calculateSpinFromCord,
  calculateSpinInertia,
  calculateStandingTime,
  calculateTangentialVelocity,
  calculateTiltInertia,
  calculateTrebuchetEnergy,
  calculateTrebuchetInertia,
  calculateTrebuchetRelease,
  findTippingSupport,
  spinDown,
  stepPendulum,
  stepTrebuchet,
  topMass,
  type TopDesign,
  type TrebuchetSpecification,
} from "../../src/physics/mechanics";

const TREBUCHET: TrebuchetSpecification = { pivotHeight: 3, shortArm: 1.5, longArm: 4.5, counterweightMass: 300, projectileMass: 8, armMass: 30 };

describe("trebuchet", () => {
  it("uses I = m b² + M a² + m_arm (a³ + b³)/(3(a + b))", () => {
    expect(calculateTrebuchetInertia(TREBUCHET)).toBeCloseTo(8 * 4.5 ** 2 + 300 * 1.5 ** 2 + (30 * (1.5 ** 3 + 4.5 ** 3)) / 18, 9);
  });

  it("conserves energy while the arm swings (RK4)", () => {
    let arm = { angle: (210 * Math.PI) / 180, angularVelocity: 0 };
    const start = calculateTrebuchetEnergy(TREBUCHET, arm);
    for (let i = 0; i < 400; i += 1) arm = stepTrebuchet(TREBUCHET, arm, 1 / 240);
    expect(arm.angle).toBeLessThan(Math.PI / 2);
    expect(Math.abs(calculateTrebuchetEnergy(TREBUCHET, arm) - start)).toBeLessThan(1e-6 * Math.abs(start) + 1e-6);
  });

  it("lets the projectile go along the tangent at speed b|ω|, and a heavier counterweight throws faster", () => {
    const speedAt = (mass: number) => {
      const spec = { ...TREBUCHET, counterweightMass: mass };
      let arm = { angle: (210 * Math.PI) / 180, angularVelocity: 0 };
      while (arm.angle > (135 * Math.PI) / 180) arm = stepTrebuchet(spec, arm, 1 / 1000);
      const release = calculateTrebuchetRelease(spec, arm);
      const radial = release.vx * Math.cos(arm.angle) + release.vy * Math.sin(arm.angle);
      expect(radial).toBeCloseTo(0, 9);
      expect(Math.hypot(release.vx, release.vy)).toBeCloseTo(4.5 * Math.abs(arm.angularVelocity), 9);
      return Math.hypot(release.vx, release.vy);
    };
    expect(speedAt(500)).toBeGreaterThan(speedAt(300));
    expect(speedAt(300)).toBeGreaterThan(speedAt(200));
  });

  it("rejects impossible machines", () => {
    expect(() => calculateTrebuchetInertia({ ...TREBUCHET, longArm: 0 })).toThrow(RangeError);
    expect(() => stepTrebuchet(TREBUCHET, { angle: 1, angularVelocity: 0 }, 0)).toThrow(RangeError);
  });
});

const TOP: TopDesign = { rimMass: 0.04, rimRadius: 0.03, hubMass: 0.01, hubRadius: 0.008, axleRadius: 0.004, tipRadius: 0.0005, centreHeight: 0.015 };

describe("spinning top", () => {
  it("adds the ring and the hub disc for the spin inertia, and uses the parallel-axis theorem for tipping", () => {
    expect(calculateSpinInertia(TOP)).toBeCloseTo(0.04 * 0.03 ** 2 + 0.5 * 0.01 * 0.008 ** 2, 15);
    expect(calculateTiltInertia(TOP)).toBeCloseTo(0.5 * 0.04 * 0.03 ** 2 + 0.25 * 0.01 * 0.008 ** 2 + 0.05 * 0.015 ** 2, 15);
    expect(topMass(TOP)).toBeCloseTo(0.05, 15);
  });

  it("turns the cord's work into spin: ½ I ω² = F L, and α = F r / I", () => {
    const spin = calculateSpinFromCord(TOP, 3, 0.5);
    expect(0.5 * calculateSpinInertia(TOP) * spin ** 2).toBeCloseTo(1.5, 9);
    expect(calculateCordAngularAcceleration(TOP, 3)).toBeCloseTo((3 * 0.004) / calculateSpinInertia(TOP), 9);
  });

  it("stands only while I₃²ω² > 4 m g h I₁", () => {
    const limit = calculateSleepingSpin(TOP);
    expect(calculateSpinInertia(TOP) ** 2 * limit ** 2).toBeCloseTo(4 * 0.05 * STANDARD_GRAVITY * 0.015 * calculateTiltInertia(TOP), 12);
    expect(calculateStandingTime(TOP, limit * 0.9, 0.3)).toBe(0);
  });

  it("slows down exactly as I ω' = −(τ_f + c ω²) says (checked against small Euler steps)", () => {
    const start = 300;
    let euler = start;
    const inertia = calculateSpinInertia(TOP);
    const friction = 0.3 * 0.05 * STANDARD_GRAVITY * 0.0005;
    const drag = 0.05 * 1.2 * 0.03 ** 5;
    for (let i = 0; i < 100_000; i += 1) euler -= ((friction + drag * euler * euler) / inertia) * 1e-4;
    expect(spinDown(TOP, start, 10, 0.3)).toBeCloseTo(euler, 2);
    const time = calculateStandingTime(TOP, start, 0.3);
    expect(spinDown(TOP, start, time, 0.3)).toBeCloseTo(calculateSleepingSpin(TOP), 6);
    // More tip friction (a rough floor) means a shorter spin.
    expect(calculateStandingTime(TOP, start, 0.6)).toBeLessThan(time);
    expect(spinDown(TOP, 10, 1e6, 0.3)).toBe(0);
  });
});

describe("pendulum step", () => {
  it("keeps the energy and, for small swings, the period 2π√(L/g)", () => {
    const length = 2;
    let state = { angle: 0.05, angularVelocity: 0 };
    const energy = (s: typeof state) => 0.5 * length * s.angularVelocity ** 2 + STANDARD_GRAVITY * (1 - Math.cos(s.angle));
    const start = energy(state);
    const period = calculatePendulumPeriod(length, STANDARD_GRAVITY);
    const dt = period / 2000;
    for (let i = 0; i < 2000; i += 1) state = stepPendulum(state, length, STANDARD_GRAVITY, dt);
    expect(state.angle).toBeCloseTo(0.05, 4);
    expect(energy(state)).toBeCloseTo(start, 9);
  });
});

describe("whirling and letting go", () => {
  it("moves along the tangent at ωr and needs a pull of m v²/r", () => {
    const top = calculateTangentialVelocity(0.8, 5, Math.PI / 2);
    expect(top.vx).toBeCloseTo(4, 12);
    expect(top.vy).toBeCloseTo(0, 12);
    const side = calculateTangentialVelocity(0.8, 5, Math.PI);
    expect(side.vx).toBeCloseTo(0, 12);
    expect(side.vy).toBeCloseTo(4, 12);
    expect(calculateCentripetalForce(0.2, 4, 0.8)).toBeCloseTo(4, 12);
  });
});

describe("stacking", () => {
  it("finds the centre of mass x̄ = Σ m x / Σ m", () => {
    expect(calculateCentreOfMass([{ x: 0, width: 1, mass: 1 }, { x: 3, width: 1, mass: 2 }])).toBeCloseTo(2, 12);
  });

  it("stands while every centre of mass is over its support, and tips at the first failing one", () => {
    const base = [-1, 1] as const;
    expect(findTippingSupport([{ x: 0, width: 1, mass: 1 }, { x: 0.4, width: 1, mass: 1 }], ...base)).toBeNull();
    expect(findTippingSupport([{ x: 0, width: 1, mass: 1 }, { x: 0.6, width: 1, mass: 1 }], ...base)).toBe(0);
    // A heavy block on top can pull a stack over even though each step looks small.
    expect(findTippingSupport([{ x: 0, width: 1, mass: 1 }, { x: 0.45, width: 1, mass: 1 }, { x: 0.9, width: 1, mass: 5 }], ...base)).toBe(0);
    expect(findTippingSupport([{ x: 1.2, width: 1, mass: 1 }], ...base)).toBe(-1);
    expect(findTippingSupport([], ...base)).toBeNull();
  });
});

describe("pulleys", () => {
  it("trades force for distance: F = m g / (n ηⁿ), rope = n h, work = m g h / ηⁿ", () => {
    expect(calculatePulleyEffort(40, 1, 1)).toBeCloseTo(40 * STANDARD_GRAVITY, 9);
    expect(calculatePulleyEffort(40, 4, 1)).toBeCloseTo(10 * STANDARD_GRAVITY, 9);
    expect(calculateRopePulled(2, 3)).toBe(6);
    expect(calculatePulleyEffort(40, 3, 0.9) * calculateRopePulled(2, 3)).toBeCloseTo(calculatePulleyWork(40, 2, 3, 0.9), 9);
    // Ideal pulleys never save work; real ones cost a little more with each pulley.
    expect(calculatePulleyWork(40, 2, 3, 1)).toBeCloseTo(calculatePulleyWork(40, 2, 1, 1), 9);
    expect(calculatePulleyWork(40, 2, 3, 0.9)).toBeGreaterThan(calculatePulleyWork(40, 2, 2, 0.9));
    expect(calculateLiftSpeed(40, 2, 0.9, 200)).toBeCloseTo((200 * 0.81) / (40 * STANDARD_GRAVITY), 12);
    expect(() => calculatePulleyEffort(40, 0, 0.9)).toThrow(RangeError);
    expect(() => calculatePulleyEffort(40, 2, 1.2)).toThrow(RangeError);
  });
});
