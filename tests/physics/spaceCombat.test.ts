import { describe, expect, it } from "vitest";
import { integrateNBody } from "../../src/physics/astronomy/nBody";
import { bodiesAt, bodyHit, gravityAt, burn, circularSpeed, recoil, specificEnergy, stepMover, type Attractor, type Mover } from "../../src/physics/astronomy/spaceCombat";
import { GRAVITATIONAL_CONSTANT, Vector2 } from "../../src/physics/core";

const planet: Attractor = { x: 0, y: 0, mu: 600, radius: 6 };

const run = (start: Mover, bodies: readonly Attractor[], seconds: number, dt = 1 / 60) => {
  let mover = start;
  for (let i = 0; i < Math.round(seconds / dt); i += 1) mover = stepMover(mover, bodies, i * dt, dt);
  return mover;
};

describe("space combat physics", () => {
  it("pulls towards each body with μ / r², adds the pulls, and notices a hit", () => {
    expect(gravityAt(20, 0, [planet]).ax).toBeCloseTo(-600 / 400, 12);
    const twin = { ...planet, x: 40 };
    expect(gravityAt(20, 0, [planet, twin]).ax).toBeCloseTo(0, 12);
    expect(bodyHit(5.9, 0, [twin, planet])).toBe(1);
    expect(bodyHit(20, 0, [twin, planet])).toBe(-1);
  });

  it("keeps a circular orbit closed and conserves energy", () => {
    const r = 20;
    const v = circularSpeed(planet.mu, r);
    const start = { x: r, y: 0, vx: 0, vy: v };
    const end = run(start, [planet], (2 * Math.PI * r) / v, 1 / 240);
    expect(end.x).toBeCloseTo(r, 1);
    expect(Math.abs(end.y)).toBeLessThan(0.2);
    expect(specificEnergy(end, [planet])).toBeCloseTo(specificEnergy(start, [planet]), 3);
  });

  it("agrees with the N-body integrator for a light body round a heavy one", () => {
    const start = { x: 25, y: 0, vx: 0, vy: 4 };
    const reference = integrateNBody(
      [
        { name: "planet", mass: planet.mu / GRAVITATIONAL_CONSTANT, position: Vector2.zero(), velocity: Vector2.zero() },
        { name: "ship", mass: 1, position: new Vector2(25, 0), velocity: new Vector2(0, 4) },
      ],
      10,
    ).bodies[1]!;
    const end = run(start, [planet], 10, 1 / 600);
    expect(end.x).toBeCloseTo(reference.position.x, 1);
    expect(end.y).toBeCloseTo(reference.position.y, 1);
  });

  it("moves in a straight line with no bodies", () => {
    expect(run({ x: 0, y: 0, vx: 3, vy: -1 }, [], 5)).toMatchObject({ x: expect.closeTo(15, 8), y: expect.closeTo(-5, 8), vx: 3, vy: -1 });
  });

  it("conserves momentum when a shell is fired", () => {
    const ship = { x: 0, y: 0, vx: 2, vy: 1 };
    const result = recoil(ship, 120, 4, 15, 0.7);
    for (const key of ["vx", "vy"] as const) expect(116 * result.ship[key] + 4 * result.shell[key]).toBeCloseTo(120 * ship[key], 9);
    expect(Math.hypot(result.shell.vx - result.ship.vx, result.shell.vy - result.ship.vy)).toBeCloseTo(15, 9);
  });

  it("follows the rocket equation for a burn", () => {
    const after = burn({ x: 0, y: 0, vx: 0, vy: 0 }, 100, 10, 45, 0);
    expect(after.vx).toBeCloseTo(45 * Math.log(100 / 90), 9);
    expect(() => burn(after, 10, 10, 45, 0)).toThrow(RangeError);
    expect(() => recoil(after, 4, 4, 1, 0)).toThrow(RangeError);
  });

  it("moves a moon round its planet with Kepler's period", () => {
    const moon: Attractor = { x: 15, y: 0, mu: 90, radius: 2, orbit: { parent: 0, distance: 15, phase: 0 } };
    const period = 2 * Math.PI * Math.sqrt(15 ** 3 / planet.mu);
    const placed = bodiesAt([planet, moon], period / 4)[1]!;
    expect(placed.x).toBeCloseTo(0, 8);
    expect(placed.y).toBeCloseTo(15, 8);
  });
});
