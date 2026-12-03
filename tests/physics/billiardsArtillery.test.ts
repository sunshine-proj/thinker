import { describe, expect, it } from "vitest";
import { STANDARD_GRAVITY } from "../../src/physics/core";
import { blastDamage, crater, createGround, groundHeight, groundWidth, settleGround, soilVolume, stepShot, REPOSE_SLOPE, type Shot } from "../../src/physics/mechanics/artillery";
import {
  BALL_RADIUS,
  BALL_RESTITUTION,
  CUSHION_RESTITUTION,
  HALF_LENGTH,
  HALF_WIDTH,
  MAX_CUE_SPEED,
  MAX_TIP_OFFSET,
  POCKETS,
  ROLLING_FRICTION,
  SLIDING_FRICTION,
  advanceOnCloth,
  bounceOffCushion,
  collideBalls,
  isMoving,
  restingBall,
  slipVelocity,
  stepTable,
  strikeBall,
  type Ball,
  type TableEvent,
} from "../../src/physics/mechanics/billiards";

const g = STANDARD_GRAVITY;
const roll = (ball: Ball, seconds: number) => {
  let current = ball;
  for (let i = 0; i < seconds * 1000; i += 1) current = advanceOnCloth(current, 0.001);
  return current;
};
function run(balls: readonly Ball[], seconds = 30) {
  let current = balls;
  const events: TableEvent[] = [];
  for (let i = 0; i < seconds * 60 && current.some(isMoving); i += 1) {
    const step = stepTable(current, 1 / 60);
    current = step.balls;
    events.push(...step.events);
  }
  return { balls: current, events };
}

describe("billiard balls on the cloth", () => {
  it("a stunned ball slides for 2v/(7μg) and then rolls at 5/7 of its speed", () => {
    const start = strikeBall(restingBall(0, 0, 0), 0, 2);
    const slide = (2 * 2) / (7 * SLIDING_FRICTION * g);
    const after = advanceOnCloth(start, slide);
    expect(after.vx).toBeCloseTo((5 / 7) * 2, 9);
    expect(Math.hypot(slipVelocity(after).x, slipVelocity(after).y)).toBeCloseTo(0, 9);
    expect(after.x).toBeCloseTo(2 * slide - 0.5 * SLIDING_FRICTION * g * slide ** 2, 9);
  });

  it("a ball struck 0.4 R above centre rolls at once and stops after v²/(2 μr g)", () => {
    const start = strikeBall(restingBall(0, 0, 0), Math.PI / 3, 0.5, 0, 0.4);
    expect(Math.hypot(slipVelocity(start).x, slipVelocity(start).y)).toBeCloseTo(0, 12);
    const end = roll(start, 20);
    expect(isMoving(end)).toBe(false);
    expect(Math.hypot(end.x, end.y)).toBeCloseTo(0.25 / (2 * ROLLING_FRICTION * g), 2);
  });

  it("back spin brings a ball back towards the cue; too hard or too far off centre is refused", () => {
    const end = roll(strikeBall(restingBall(0, 0, 0), 0, 0.5, 0, -0.5), 30);
    const flat = roll(strikeBall(restingBall(0, 0, 0), 0, 0.5), 30);
    expect(end.x).toBeLessThan(flat.x);
    expect(() => strikeBall(restingBall(0, 0, 0), 0, MAX_CUE_SPEED + 1)).toThrow(RangeError);
    expect(() => strikeBall(restingBall(0, 0, 0), 0, 1, 0.4, 0.4)).toThrow(RangeError);
    expect(() => strikeBall(restingBall(0, 0, 0), 0, 1, MAX_TIP_OFFSET, 0)).not.toThrow();
  });
});

describe("collisions", () => {
  const touching = (speed: number, height = 0): [Ball, Ball] => [strikeBall(restingBall(0, 0, 0), 0, speed, 0, height), restingBall(1, 2 * BALL_RADIUS - 1e-6, 0)];

  it("conserves momentum and separates at e times the approach speed", () => {
    const [a, b, speed] = collideBalls(...touching(2))!;
    expect(speed).toBeCloseTo(2, 9);
    expect(a.vx + b.vx).toBeCloseTo(2, 12);
    expect(b.vx - a.vx).toBeCloseTo(BALL_RESTITUTION * 2, 12);
    expect(collideBalls(a, b)).toBeNull();
    expect(collideBalls(restingBall(0, 0, 0), restingBall(1, 1, 0))).toBeNull();
  });

  it("a full elastic hit stops a rolling cue ball, whose spin then drives it on to 2/7 of its speed", () => {
    const [cue] = collideBalls(...touching(2, 0.4), 1)!;
    expect(cue.vx).toBeCloseTo(0, 12);
    const slide = (2 * 2) / (7 * SLIDING_FRICTION * g);
    expect(advanceOnCloth(cue, slide).vx).toBeCloseTo((2 / 7) * 2, 6);
    const [drawn] = collideBalls(...touching(2, -0.4), 1)!;
    expect(advanceOnCloth(drawn, slide).vx).toBeCloseTo((-2 / 7) * 2, 6);
    const [stunned] = collideBalls(...touching(2, 0), 1)!;
    expect(advanceOnCloth(stunned, 0.1).vx).toBeCloseTo(0, 9);
  });

  it("an off-centre hit on a still ball sends the two off at nearly a right angle", () => {
    const cue = strikeBall(restingBall(0, 0, 0), 0, 2);
    const object = restingBall(1, 2 * BALL_RADIUS * Math.cos(0.6) - 1e-7, 2 * BALL_RADIUS * Math.sin(0.6) - 1e-7);
    const [a, b] = collideBalls(cue, object, 1)!;
    expect(a.vx * b.vx + a.vy * b.vy).toBeCloseTo(0, 9);
    expect(a.vx ** 2 + a.vy ** 2 + b.vx ** 2 + b.vy ** 2).toBeCloseTo(4, 9);
  });
});

describe("cushions and pockets", () => {
  it("reverses and shrinks the speed into a cushion; side spin changes the angle off it", () => {
    const into = { ...restingBall(0, 0, 0), vx: 1, vy: -1 };
    const plain = bounceOffCushion(into, 0, 1);
    expect(plain.vy).toBeCloseTo(CUSHION_RESTITUTION, 12);
    expect(plain.vx).toBeLessThan(1);
    const spun = bounceOffCushion({ ...into, wz: 80 }, 0, 1);
    expect(spun.vx).not.toBeCloseTo(plain.vx, 3);
    expect(Math.abs(spun.wz)).toBeLessThan(80);
    expect(bounceOffCushion({ ...into, vy: 1 }, 0, 1).vy).toBe(1);
  });

  it("pots a ball rolled into any pocket and bounces one rolled at a cushion", () => {
    POCKETS.forEach((pocket, index) => {
      const from = { x: pocket.x * 0.7, y: pocket.y * 0.7 };
      const direction = Math.atan2(pocket.y - from.y, pocket.x - from.x);
      const result = run([strikeBall(restingBall(0, from.x, from.y), direction, 1.5, 0, 0.4)]);
      expect(result.events.find((event) => event.kind === "pot")).toMatchObject({ pocket: index });
      expect(result.balls[0]!.potted).toBe(true);
    });
    const wall = run([strikeBall(restingBall(0, 0.8, 0), Math.PI / 2, 1, 0, 0.4)]);
    expect(wall.events.some((event) => event.kind === "cushion")).toBe(true);
    expect(wall.balls[0]!.potted).toBe(false);
  });

  it("keeps 22 balls on the table through the hardest break, with none overlapping", () => {
    const balls = [strikeBall(restingBall(0, -1, 0.02), 0, MAX_CUE_SPEED)];
    let id = 1;
    for (let row = 0; row < 6; row += 1) for (let i = 0; i <= row; i += 1) balls.push(restingBall(id++, 0.6 + row * BALL_RADIUS * 1.74, (i - row / 2) * BALL_RADIUS * 2.01));
    const result = run(balls, 60);
    expect(result.balls.some(isMoving)).toBe(false);
    const on = result.balls.filter((ball) => !ball.potted);
    for (const ball of on) expect(Math.abs(ball.x) <= HALF_LENGTH && Math.abs(ball.y) <= HALF_WIDTH).toBe(true);
    for (const a of on) for (const b of on) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * BALL_RADIUS * 0.9);
  });
});

describe("artillery", () => {
  const fly = (shot: Shot, air: { gravity: number; wind: number; drag: number }, seconds: number, dt = 1 / 120) => {
    let current = shot;
    for (let i = 0; i < Math.round(seconds / dt); i += 1) current = stepShot(current, air, dt);
    return current;
  };

  it("is an exact parabola in vacuum, where wind does nothing", () => {
    const end = fly({ x: 0, y: 0, vx: 20, vy: 20 }, { gravity: g, wind: 15, drag: 0 }, 2);
    expect(end.x).toBeCloseTo(40, 9);
    expect(end.y).toBeCloseTo(40 - 0.5 * g * 4, 9);
  });

  it("drag shortens the shot, wind carries it, and a long fall reaches the terminal speed √(g/k)", () => {
    const air = { gravity: g, wind: 0, drag: 0.01 };
    const calm = fly({ x: 0, y: 0, vx: 20, vy: 20 }, air, 2);
    expect(calm.x).toBeLessThan(40);
    expect(fly({ x: 0, y: 0, vx: 20, vy: 20 }, { ...air, wind: 10 }, 2).x).toBeGreaterThan(calm.x);
    expect(-fly({ x: 0, y: 0, vx: 0, vy: 0 }, air, 30).vy).toBeCloseTo(Math.sqrt(g / 0.01), 4);
    // The air as a whole at rest relative to the shell: it is simply carried along.
    expect(fly({ x: 0, y: 0, vx: 10, vy: 0 }, { gravity: g, wind: 10, drag: 0.05 }, 0.01).vx).toBeCloseTo(10, 3);
    expect(() => stepShot({ x: 0, y: 0, vx: 0, vy: 0 }, { gravity: g, wind: 0, drag: -1 }, 0.1)).toThrow(RangeError);
  });

  it("craters the ground, then lets the soil slide to the angle of repose without losing any", () => {
    const flat = createGround(40, 0.5, () => 10);
    expect(groundWidth(flat)).toBe(40);
    const hit = crater(flat, 20, 10, 4);
    expect(groundHeight(hit, 20)).toBeCloseTo(6, 9);
    expect(soilVolume(flat) - soilVolume(hit)).toBeCloseTo((Math.PI * 16) / 2, 0);
    let current = hit;
    for (let i = 0; i < 2000; i += 1) {
      const pass = settleGround(current);
      current = pass.ground;
      if (pass.settled) break;
    }
    expect(settleGround(current).settled).toBe(true);
    expect(soilVolume(current)).toBeCloseTo(soilVolume(hit), 6);
    for (let i = 1; i < current.heights.length; i += 1) expect(Math.abs(current.heights[i]! - current.heights[i - 1]!)).toBeLessThanOrEqual(REPOSE_SLOPE * 0.5 + 0.011);
    // A blast deep underground drops the soil above into the hole.
    expect(groundHeight(crater(flat, 20, 3, 2), 20)).toBeCloseTo(6, 9);
  });

  it("damage falls from full at the centre to nothing at the blast radius", () => {
    expect(blastDamage(0, 4, 50)).toBe(50);
    expect(blastDamage(2, 4, 50)).toBe(25);
    expect(blastDamage(9, 4, 50)).toBe(0);
  });
});
