import { describe, expect, it } from "vitest";
import { Vector2, Vector3 } from "../../src/physics/core";
import {
  advanceChargedParticleBoris,
  calculateApplianceResistance,
  calculateCoaxialDipoleEnergy,
  calculateCoaxialDipoleForce,
  calculateDynamoCurrent,
  calculateDynamoDecayRate,
  calculateDynamoVoltage,
  calculateElectricPotential,
  calculateLoadEnergy,
  calculateParallelLoad,
  calculateParallelSpeed,
  calculateTrackMagnetEnergy,
  calculateTrackMagnetForce,
  pedalStroke,
  stepChargeInField,
  stepDynamo,
  type DynamoSpecification,
} from "../../src/physics/electromagnetism";

describe("magnet forces", () => {
  it("falls off as 1/d⁴: twice as far, sixteen times weaker", () => {
    expect(calculateCoaxialDipoleForce(10, 10, 0.2) / calculateCoaxialDipoleForce(10, 10, 0.4)).toBeCloseTo(16, 9);
    expect(calculateCoaxialDipoleForce(10, 10, 0.1)).toBeCloseTo((3 * 1.25663706127e-6 * 100) / (2 * Math.PI * 1e-4), 12);
  });

  it("is the slope of the energy: F = −dU/dx along the track, attracting towards the magnet and repelling away", () => {
    for (const mode of ["attract", "repel"] as const) {
      for (const dx of [-0.3, -0.05, 0.02, 0.25]) {
        const h = 1e-6;
        const slope = (calculateTrackMagnetEnergy(80, 20, dx + h, 0.1, mode) - calculateTrackMagnetEnergy(80, 20, dx - h, 0.1, mode)) / (2 * h);
        expect(calculateTrackMagnetForce(80, 20, dx, 0.1, mode)).toBeCloseTo(-slope, 6);
      }
    }
    expect(calculateTrackMagnetForce(80, 20, 0.2, 0.1, "attract")).toBeLessThan(0);
    expect(calculateTrackMagnetForce(80, 20, 0.2, 0.1, "repel")).toBeGreaterThan(0);
    expect(calculateTrackMagnetForce(80, 20, 0.2, 0.1, "off")).toBe(0);
    expect(calculateTrackMagnetForce(80, 20, 0, 0.1, "attract")).toBeCloseTo(0, 12);
    expect(calculateCoaxialDipoleEnergy(80, 20, 0.1)).toBeLessThan(0);
  });
});

const DYNAMO: DynamoSpecification = { constant: 0.25, coilResistance: 0.5, inertia: 0.12, friction: 0.002 };

describe("bike dynamo", () => {
  it("makes voltage in proportion to spin, and parallel appliances lower the total resistance", () => {
    expect(calculateDynamoVoltage(DYNAMO, 40, Number.POSITIVE_INFINITY)).toBeCloseTo(10, 12);
    expect(calculateDynamoVoltage(DYNAMO, 80, Number.POSITIVE_INFINITY)).toBeCloseTo(20, 12);
    expect(calculateApplianceResistance(12, 6)).toBeCloseTo(24, 12);
    expect(calculateParallelLoad([24, 12])).toBeCloseTo(8, 12);
    expect(calculateParallelLoad([])).toBe(Number.POSITIVE_INFINITY);
    // V = I R and I = ε / (R + r).
    const load = 8;
    expect(calculateDynamoVoltage(DYNAMO, 50, load)).toBeCloseTo(calculateDynamoCurrent(DYNAMO, 50, load) * load, 12);
  });

  it("brakes harder with more appliances, and a pedal stroke adds ΔL/J", () => {
    expect(calculateDynamoDecayRate(DYNAMO, 3)).toBeGreaterThan(calculateDynamoDecayRate(DYNAMO, 24));
    expect(calculateDynamoDecayRate(DYNAMO, Number.POSITIVE_INFINITY)).toBeCloseTo(DYNAMO.friction / DYNAMO.inertia, 12);
    expect(pedalStroke(DYNAMO, 10, 0.6)).toBeCloseTo(15, 12);
  });

  it("accounts for every joule: lost spin energy = energy to the appliances + coil heating + friction", () => {
    const load = 6;
    const start = 60;
    const seconds = 3;
    const end = stepDynamo(DYNAMO, start, load, seconds);
    const kineticLost = 0.5 * DYNAMO.inertia * (start ** 2 - end ** 2);
    const toLoad = calculateLoadEnergy(DYNAMO, start, load, seconds);
    const lambda = calculateDynamoDecayRate(DYNAMO, load);
    const spinSquared = (start ** 2 * (1 - Math.exp(-2 * lambda * seconds))) / (2 * lambda);
    const coil = (DYNAMO.constant ** 2 * DYNAMO.coilResistance) / (load + DYNAMO.coilResistance) ** 2 * spinSquared;
    const friction = DYNAMO.friction * spinSquared;
    expect(toLoad + coil + friction).toBeCloseTo(kineticLost, 9);
  });
});

describe("a charge moving among charges", () => {
  it("conserves ½ m v² + q V (RK4)", () => {
    const sources = [{ chargeCoulombs: 20e-6, position: new Vector2(5, 1) }, { chargeCoulombs: -20e-6, position: new Vector2(9, -1.5) }];
    const q = 2e-6;
    const m = 0.05;
    let state = { position: new Vector2(0, 0), velocity: new Vector2(5, 0.5) };
    const energy = (s: typeof state) => 0.5 * m * s.velocity.magnitudeSquared + q * calculateElectricPotential(sources, s.position);
    const start = energy(state);
    for (let i = 0; i < 300; i += 1) state = stepChargeInField(state, q, m, sources, 1 / 120);
    expect(energy(state)).toBeCloseTo(start, 6);
    expect(state.position.x).toBeGreaterThan(5);
  });

  it("is pushed by like charges and pulled by unlike ones", () => {
    const start = { position: new Vector2(0, 0), velocity: new Vector2(0, 0) };
    const like = stepChargeInField(start, 1e-6, 0.05, [{ chargeCoulombs: 5e-6, position: new Vector2(1, 0) }], 0.01);
    const unlike = stepChargeInField(start, 1e-6, 0.05, [{ chargeCoulombs: -5e-6, position: new Vector2(1, 0) }], 0.01);
    expect(like.velocity.x).toBeLessThan(0);
    expect(unlike.velocity.x).toBeGreaterThan(0);
    expect(() => calculateElectricPotential([{ chargeCoulombs: 1e-6, position: new Vector2(0, 0) }], new Vector2(0, 0))).toThrow(RangeError);
  });
});

describe("Lorentz force in a uniform field", () => {
  it("makes a helix: after one turn the particle is back on its circle, moved v∥ T along the field", () => {
    const field = new Vector3(Math.cos(1), Math.sin(1), 0).scale(4);
    const velocity = new Vector3(3, -1, 2);
    const parallel = calculateParallelSpeed(velocity, field);
    const period = (2 * Math.PI) / 4; // q/m = 1, B = 4
    const steps = 4000;
    let particle = { position: new Vector3(0, 0, 0), velocity };
    for (let i = 0; i < steps; i += 1) {
      particle = advanceChargedParticleBoris(particle, { chargeCoulombs: 1, massKilograms: 1, electric: new Vector3(0, 0, 0), magnetic: field, timeStepSeconds: period / steps });
    }
    const expected = field.scale(1 / 4).scale(parallel * period);
    expect(particle.position.distanceTo(expected)).toBeLessThan(1e-3);
    expect(particle.velocity.magnitude).toBeCloseTo(velocity.magnitude, 9);
    expect(calculateParallelSpeed(particle.velocity, field)).toBeCloseTo(parallel, 9);
    expect(calculateParallelSpeed(velocity, new Vector3(0, 0, 0))).toBe(0);
  });
});
