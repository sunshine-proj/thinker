import { describe, expect, it } from "vitest";
import { COUPLING, SOFTENING, forceSign, magnetPotential, magnetPullForce, magneticForce, stepCoilHeat, stepMagneticBody, type Surroundings } from "../../src/physics/electromagnetism/magneticPull";
import { STANDARD_GRAVITY } from "../../src/physics/core";

const open: Surroundings = { mass: 1, material: "magnet", coils: [], solids: [], segments: [] };

describe("magnetic pull physics", () => {
  it("is the slope of its potential", () => {
    for (const r of [0.5, 2, 6]) {
      const h = 1e-5;
      const slope = (magnetPotential(r + h, 1, 1) - magnetPotential(r - h, 1, 1)) / (2 * h);
      expect(magnetPullForce(r, 1)).toBeCloseTo(slope, 4);
    }
  });

  it("falls off as 1/r⁴ far away, scales with current and vanishes at the centre", () => {
    expect(magnetPullForce(200, 1) / magnetPullForce(400, 1)).toBeCloseTo(16, 1);
    expect(magnetPullForce(1000, 1) / ((3 * COUPLING) / 1000 ** 4)).toBeCloseTo(1, 4);
    expect(magnetPullForce(3, 2)).toBeCloseTo(2 * magnetPullForce(3, 1), 10);
    expect(magnetPullForce(0, 1)).toBe(0);
    expect(SOFTENING).toBeGreaterThan(0);
    expect(() => magnetPullForce(-1, 1)).toThrow(RangeError);
  });

  it("pulls opposite poles, pushes like ones, always pulls steel and ignores aluminium", () => {
    expect([forceSign("magnet", "S"), forceSign("magnet", "N"), forceSign("steel", "N"), forceSign("aluminium", "S")]).toEqual([1, -1, 1, 0]);
    const coil = { x: 3, y: 0, pole: "S" as const, current: 1 };
    expect(magneticForce({ x: 0, y: 0 }, "magnet", [coil]).fx).toBeGreaterThan(0);
    expect(magneticForce({ x: 0, y: 0 }, "magnet", [{ ...coil, pole: "N" }]).fx).toBeLessThan(0);
  });

  it("falls freely with no magnets and rests on a floor", () => {
    const step = stepMagneticBody({ x: 0, y: 5, vx: 0, vy: 0 }, open, 0.01);
    expect(step.vy).toBeCloseTo(-STANDARD_GRAVITY * 0.01, 3);
    let ball = { x: 0, y: 2, vx: 2, vy: 0 };
    for (let i = 0; i < 2000; i += 1) ball = stepMagneticBody(ball, { ...open, segments: [{ x1: -50, y1: 0, x2: 50, y2: 0, friction: 0.05 }] }, 1 / 100);
    expect(ball.y).toBeCloseTo(0.35, 2);
    expect(Math.abs(ball.vx)).toBeLessThan(0.05);
  });

  it("keeps a taut string at its length", () => {
    let ball = { x: 4, y: 0, vx: 0, vy: 0 };
    for (let i = 0; i < 500; i += 1) {
      ball = stepMagneticBody(ball, { ...open, rope: { x: 0, y: 0, length: 4 } }, 1 / 100);
      expect(Math.hypot(ball.x, ball.y)).toBeLessThanOrEqual(4 + 1e-9);
    }
  });

  it("heats with the square of the current and cools back down", () => {
    expect(stepCoilHeat(0, 2, true, 1)).toBeCloseTo(4 * stepCoilHeat(0, 1, true, 1), 10);
    expect(stepCoilHeat(0.8, 1, false, 1)).toBeLessThan(0.8);
  });
});
