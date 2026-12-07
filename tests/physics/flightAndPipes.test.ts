import { describe, expect, it } from "vitest";
import {
  LIGHT_PLANE,
  calculateFlightForces,
  calculateLiftSlope,
  calculatePoiseuilleFlow,
  calculatePoiseuilleResistance,
  calculateRequiredLiftCoefficient,
  stepFlight,
} from "../../src/physics/fluids";

describe("the flight model", () => {
  it("holds level flight at the trim angle and stalls when pulled too far", () => {
    const speed = 40;
    const trim = calculateRequiredLiftCoefficient(LIGHT_PLANE.mass, speed, LIGHT_PLANE.wingArea) / calculateLiftSlope(LIGHT_PLANE.aspectRatio);
    const level = { x: 0, height: 100, vx: speed, vy: 0, onGround: false };
    const forces = calculateFlightForces(LIGHT_PLANE, level, { pitch: trim, throttle: 0 });
    expect(forces.lift).toBeCloseTo(LIGHT_PLANE.mass * 9.80665, 3);
    const next = stepFlight(LIGHT_PLANE, level, { pitch: trim, throttle: forces.drag / (LIGHT_PLANE.maximumThrust * Math.cos(trim)) }, 1 / 60);
    expect(next.vy).toBeCloseTo(0, 2);
    expect(next.vx).toBeCloseTo(speed, 3);
    expect(calculateFlightForces(LIGHT_PLANE, level, { pitch: 0.5, throttle: 0 }).stalled).toBe(true);
    expect(() => stepFlight(LIGHT_PLANE, level, { pitch: 0, throttle: 0 }, 0)).toThrow(RangeError);
  });

  it("adds the resistance of long pipes the way Poiseuille's law does", () => {
    const r = calculatePoiseuilleResistance(0.03, 10, 0.1);
    expect(calculatePoiseuilleFlow(0.03, 10, 0.1, 50_000)).toBeCloseTo(50_000 / r, 12);
    expect(() => calculatePoiseuilleResistance(0, 1, 1)).toThrow(RangeError);
  });
});
