import { describe, expect, it } from "vitest";
import { STANDARD_GRAVITY, LUNAR_GRAVITY } from "../../src/physics/core";
import {
  AIRBAG_CUSHION,
  BELT_STRETCH,
  DASHBOARD_GIVE,
  TWIG,
  calculateBucklingLoad,
  calculateCrash,
  calculatePassengerStoppingDistance,
  kmhToMs,
  solveLinear,
  solveTruss,
} from "../../src/physics/mechanics";
import {
  CAPTURE_SPEED,
  GOLF_BALL_RADIUS,
  GOLF_SURFACES,
  calculatePuttSpeed,
  calculateRollDistance,
  RAMP_BLEND,
  isAtRest,
  obstacleWalls,
  reflectOffWall,
  sampleTerrain,
  stepGolfBall,
  surfaceAcceleration,
  type GolfBall,
  type GolfCourse,
} from "../../src/physics/mechanics/miniGolf";

const flat = (overrides: Partial<GolfCourse> = {}): GolfCourse => ({ walls: [], zones: [], terrain: [], obstacles: [], hole: { x: 100, y: 100 }, gravity: STANDARD_GRAVITY, ...overrides });
function roll(course: GolfCourse, ball: GolfBall, seconds = 60) {
  let state = ball;
  const events: string[] = [];
  for (let i = 0; i < seconds * 500; i += 1) {
    const step = stepGolfBall(course, state, 1 / 500);
    state = step.ball;
    events.push(...step.events);
    if (events.includes("holed") || events.includes("water") || isAtRest(course, state)) break;
  }
  return { ball: state, events };
}

describe("mini golf", () => {
  it("a putt on flat green stops after v²/(2 μ g)", () => {
    const expected = calculateRollDistance(2, GOLF_SURFACES.green.rollingResistance);
    expect(expected).toBeCloseTo(4 / (2 * 0.065 * STANDARD_GRAVITY), 9);
    expect(roll(flat(), { x: 0, y: 0, vx: 2, vy: 0 }).ball.x).toBeCloseTo(expected, 2);
    expect(calculatePuttSpeed(expected, GOLF_SURFACES.green.rollingResistance)).toBeCloseTo(2, 9);
  });

  it("ice lets it roll far and sand stops it quickly; on the Moon it rolls 6 times further", () => {
    const ice = roll(flat({ zones: [{ surface: "ice", x0: -1, y0: -1, x1: 99, y1: 1 }] }), { x: 0, y: 0, vx: 1, vy: 0 }).ball.x;
    const sand = roll(flat({ zones: [{ surface: "sand", x0: -1, y0: -1, x1: 99, y1: 1 }] }), { x: 0, y: 0, vx: 1, vy: 0 }).ball.x;
    const green = roll(flat(), { x: 0, y: 0, vx: 1, vy: 0 }).ball.x;
    expect(ice).toBeGreaterThan(4 * green);
    expect(sand).toBeLessThan(green / 5);
    const moon = roll(flat({ gravity: LUNAR_GRAVITY }), { x: 0, y: 0, vx: 1, vy: 0 }).ball.x;
    expect(moon / green).toBeCloseTo(STANDARD_GRAVITY / LUNAR_GRAVITY, 1);
  });

  it("speeds up downhill at (5/7) g sin θ and rests on a slope gentler than its rolling resistance", () => {
    const tilted = (degrees: number) => ({ kind: "ramp" as const, axis: "x" as const, from: -10, to: 10, rise: -(20 - RAMP_BLEND) * Math.tan((degrees * Math.PI) / 180) });
    const course = flat({ terrain: [tilted(10)], zones: [{ surface: "ice", x0: -10, y0: -10, x1: 10, y1: 10 }] });
    const step = stepGolfBall(course, { x: 0, y: 0, vx: 0, vy: 0 }, 0.001).ball;
    const theta = (10 * Math.PI) / 180;
    // Along the slope: (5/7) g sin θ − μ g cos θ. In plan view the speed along x is that times cos θ.
    const along = (5 / 7) * STANDARD_GRAVITY * Math.sin(theta);
    const expected = along * Math.cos(theta) - GOLF_SURFACES.ice.rollingResistance * STANDARD_GRAVITY * Math.cos(theta);
    expect(step.vx / 0.001).toBeCloseTo(expected, 6);
    expect(isAtRest(flat({ terrain: [tilted(2)] }), { x: 0, y: 0, vx: 0, vy: 0 })).toBe(true);
    expect(isAtRest(flat({ terrain: [tilted(10)] }), { x: 0, y: 0, vx: 0, vy: 0 })).toBe(false);
  });

  it("ramps are rounded and continuous, and reach exactly their rise", () => {
    const course = flat({ terrain: [{ kind: "ramp", axis: "x", from: 1, to: 3, rise: 0.2 }] });
    expect(sampleTerrain(course, 0, 0).height).toBe(0);
    expect(sampleTerrain(course, 5, 0).height).toBeCloseTo(0.2, 12);
    expect(sampleTerrain(course, 2, 0).height).toBeCloseTo(0.1, 12);
    for (const edge of [1, 1 + RAMP_BLEND, 3 - RAMP_BLEND, 3]) {
      const below = sampleTerrain(course, edge - 1e-7, 0);
      const above = sampleTerrain(course, edge + 1e-7, 0);
      expect(above.height).toBeCloseTo(below.height, 6);
      expect(above.dx).toBeCloseTo(below.dx, 5);
    }
    expect(() => sampleTerrain(flat({ terrain: [{ kind: "ramp", axis: "y", from: 2, to: 2, rise: 1 }] }), 0, 0)).toThrow(RangeError);
  });

  it("the terrain derivatives match finite differences", () => {
    const course = flat({ terrain: [{ kind: "mound", x: 0.3, y: -0.2, height: 0.15, radius: 0.5 }] });
    const h = 1e-5;
    const at = (x: number, y: number) => sampleTerrain(course, x, y);
    const centre = at(0.6, 0.1);
    expect(centre.dx).toBeCloseTo((at(0.6 + h, 0.1).height - at(0.6 - h, 0.1).height) / (2 * h), 6);
    expect(centre.dy).toBeCloseTo((at(0.6, 0.1 + h).height - at(0.6, 0.1 - h).height) / (2 * h), 6);
    expect(centre.dxx).toBeCloseTo((at(0.6 + h, 0.1).dx - at(0.6 - h, 0.1).dx) / (2 * h), 5);
    expect(centre.dxy).toBeCloseTo((at(0.6, 0.1 + h).dx - at(0.6, 0.1 - h).dx) / (2 * h), 5);
    expect(centre.dyy).toBeCloseTo((at(0.6, 0.1 + h).dy - at(0.6, 0.1 - h).dy) / (2 * h), 5);
  });

  it("conserves energy on a curved surface without rolling resistance", () => {
    const course = flat({ terrain: [{ kind: "mound", x: 0, y: 0, height: -0.12, radius: 0.5 }] });
    const energy = (x: number, y: number, vx: number, vy: number) => {
      const t = sampleTerrain(course, x, y);
      return 0.7 * (vx ** 2 + vy ** 2 + (t.dx * vx + t.dy * vy) ** 2) + STANDARD_GRAVITY * t.height;
    };
    let [x, y, vx, vy] = [-0.6, 0.15, 0.9, 0.1];
    const start = energy(x, y, vx, vy);
    const dt = 1 / 4000;
    let worst = 0;
    for (let i = 0; i < 4 / dt; i += 1) {
      const a = surfaceAcceleration(sampleTerrain(course, x, y), { x: vx, y: vy }, STANDARD_GRAVITY);
      vx += a.x * dt;
      vy += a.y * dt;
      x += vx * dt;
      y += vy * dt;
      worst = Math.max(worst, Math.abs(energy(x, y, vx, vy) - start));
    }
    expect(worst / Math.abs(start)).toBeLessThan(0.01);
  });

  it("a moving obstacle bounces the ball in its own frame", () => {
    // A heavy wall advancing at u meets a still ball: the ball leaves at (1 + e) u.
    const course = flat({ obstacles: [{ kind: "slider", a: { x: 0, y: -1 }, b: { x: 0, y: 1 }, travel: { x: 0.5, y: 0 }, period: 4, phase: 0, restitution: 0.8 }] });
    const [wall] = obstacleWalls(course, 0);
    const u = wall!.velocityAt({ x: 0, y: 0 }).x;
    expect(u).toBeCloseTo((0.5 * 2 * Math.PI) / 4, 12);
    const hit = stepGolfBall(course, { x: GOLF_BALL_RADIUS, y: 0, vx: 0, vy: 0 }, 0.001);
    expect(hit.events).toContain("wall");
    expect(hit.ball.vx).toBeCloseTo(1.8 * u, 2);
    // A spinner's blade tip moves at ω r.
    const spinner = obstacleWalls(flat({ obstacles: [{ kind: "spinner", x: 0, y: 0, length: 0.5, blades: 4, angularSpeed: 2, phase: 0, restitution: 0.6 }] }), 0);
    expect(spinner).toHaveLength(4);
    const tip = spinner[0]!.velocityAt(spinner[0]!.b);
    expect(Math.hypot(tip.x, tip.y)).toBeCloseTo(1, 12);
  });

  it("bounces: equal angles with e = 1, a flatter exit with e < 1", () => {
    const v = { x: 1, y: -1 };
    expect(reflectOffWall(v, { x: 0, y: 1 }, 1)).toEqual({ x: 1, y: 1 });
    const soft = reflectOffWall(v, { x: 0, y: 1 }, 0.5);
    expect(soft.x).toBe(1);
    expect(soft.y).toBeCloseTo(0.5, 12);
    expect(reflectOffWall({ x: 1, y: 1 }, { x: 0, y: 1 }, 0.5)).toEqual({ x: 1, y: 1 });
    expect(() => reflectOffWall(v, { x: 0, y: 1 }, 1.5)).toThrow(RangeError);
    const wall = flat({ walls: [{ a: { x: 1, y: -5 }, b: { x: 1, y: 5 }, restitution: 0.6 }] });
    const result = roll(wall, { x: 0, y: 0, vx: 1.5, vy: 0 });
    expect(result.events).toContain("wall");
    expect(result.ball.x).toBeLessThan(1);
  });

  it("the cup catches slow balls and lets fast ones skip over; water ends the shot", () => {
    const course = flat({ hole: { x: 0.5, y: 0 } });
    expect(roll(course, { x: 0, y: 0, vx: 1.2, vy: 0 }).events).toContain("holed");
    const fast = roll(course, { x: 0, y: 0, vx: 3.5, vy: 0 });
    expect(fast.events).toContain("lip");
    expect(fast.events).not.toContain("holed");
    expect(CAPTURE_SPEED).toBeGreaterThan(1);
    const wet = roll(flat({ zones: [{ surface: "water", x0: 0.3, y0: -1, x1: 2, y1: 1 }] }), { x: 0, y: 0, vx: 1, vy: 0 });
    expect(wet.events).toContain("water");
  });
});

describe("crash safety", () => {
  it("the impulse is fixed; a longer stopping distance means a longer time and a smaller force", () => {
    const v = kmhToMs(50);
    const bare = calculateCrash(0.06, v, { crumple: 0.3, seatbelt: false, airbag: false });
    const belted = calculateCrash(0.06, v, { crumple: 0.3, seatbelt: true, airbag: false });
    expect(bare.impulse).toBeCloseTo(belted.impulse, 12);
    expect(bare.stoppingDistance).toBe(DASHBOARD_GIVE);
    expect(belted.stoppingDistance).toBeCloseTo(0.3 + BELT_STRETCH, 12);
    expect(belted.averageForce).toBeCloseTo(belted.impulse / belted.stoppingTime, 9);
    expect(bare.averageForce / belted.averageForce).toBeCloseTo(belted.stoppingDistance / bare.stoppingDistance, 9);
  });

  it("unbelted, the crumple zone doesn't help; an airbag does", () => {
    expect(calculatePassengerStoppingDistance({ crumple: 0.7, seatbelt: false, airbag: false })).toBe(DASHBOARD_GIVE);
    expect(calculatePassengerStoppingDistance({ crumple: 0.7, seatbelt: false, airbag: true })).toBe(AIRBAG_CUSHION);
    expect(calculatePassengerStoppingDistance({ crumple: 0.7, seatbelt: true, airbag: true })).toBeGreaterThan(calculatePassengerStoppingDistance({ crumple: 0.7, seatbelt: true, airbag: false }));
    // Twice the speed: four times the force for the same parts.
    const parts = { crumple: 0.5, seatbelt: true, airbag: true };
    expect(calculateCrash(1, 20, parts).averageForce / calculateCrash(1, 10, parts).averageForce).toBeCloseTo(4, 9);
  });
});

describe("truss bridges", () => {
  const W = 4.9;
  it("solves a linear system and spots a singular one", () => {
    const [x, y] = solveLinear([[2, 1], [1, 3]], [3, 5])!;
    expect(x).toBeCloseTo(0.8, 12);
    expect(y).toBeCloseTo(1.4, 12);
    expect(solveLinear([[1, 2], [2, 4]], [1, 2])).toBeNull();
  });

  it("an A-frame under a load at its top: both legs squeezed by W / (2 sin θ)", () => {
    const result = solveTruss([{ x: 0, y: 0, fixed: true }, { x: 1, y: 0, fixed: true }, { x: 0.5, y: 0.5 }], [{ a: 0, b: 2 }, { a: 1, b: 2 }], [{ joint: 2, fx: 0, fy: -W }]);
    expect(result.rigid).toBe(true);
    const leg = -W / (2 * Math.sin(Math.PI / 4));
    expect(result.forces[0]).toBeCloseTo(leg, 6);
    expect(result.forces[1]).toBeCloseTo(leg, 6);
    expect(result.utilisation[0]).toBeCloseTo(-leg / calculateBucklingLoad(TWIG, Math.SQRT1_2), 6);
  });

  it("a V of two sticks hangs a load in tension; a square without a diagonal folds", () => {
    // A single stick can swing sideways, so on its own it is a mechanism; a second stick makes a rigid V.
    expect(solveTruss([{ x: 0, y: 1, fixed: true }, { x: 0, y: 0.5 }], [{ a: 0, b: 1 }], [{ joint: 1, fx: 0, fy: -W }]).rigid).toBe(false);
    const vee = solveTruss([{ x: -0.5, y: 1, fixed: true }, { x: 0.5, y: 1, fixed: true }, { x: 0, y: 0.5 }], [{ a: 0, b: 2 }, { a: 1, b: 2 }], [{ joint: 2, fx: 0, fy: -W }]);
    expect(vee.forces[0]).toBeCloseTo(W / (2 * Math.SQRT1_2), 6);
    const square = solveTruss([{ x: 0, y: 0, fixed: true }, { x: 1, y: 0, fixed: true }, { x: 0, y: 1 }, { x: 1, y: 1 }], [{ a: 0, b: 2 }, { a: 1, b: 3 }, { a: 2, b: 3 }], [{ joint: 2, fx: 1, fy: 0 }]);
    expect(square.rigid).toBe(false);
    const braced = solveTruss([{ x: 0, y: 0, fixed: true }, { x: 1, y: 0, fixed: true }, { x: 0, y: 1 }, { x: 1, y: 1 }], [{ a: 0, b: 2 }, { a: 1, b: 3 }, { a: 2, b: 3 }, { a: 0, b: 3 }], [{ joint: 2, fx: 1, fy: 0 }]);
    expect(braced.rigid).toBe(true);
  });

  it("long sticks buckle much more easily: Euler's load falls as 1/L²", () => {
    expect(calculateBucklingLoad(TWIG, 0.5) / calculateBucklingLoad(TWIG, 1)).toBeCloseTo(4, 9);
    expect(calculateBucklingLoad(TWIG, 0.5)).toBeGreaterThan(10);
    expect(calculateBucklingLoad(TWIG, 1)).toBeLessThan(TWIG.knotStrength);
  });
});
