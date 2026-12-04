import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/arcade/arcadeTypes";
import { BALL_RACK, FLOOR_Y, PX_PER_M, RALLIES, createRally, dominoRally, runRally, stepRally, type RallyState } from "../../src/features/games3d/domino-rally/rules";
import { STANDARD_GRAVITY } from "../../src/physics/core";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const rings = (level: number, height: number, ball: number) => {
  const { slide } = runRally(level, height, ball);
  return slide >= RALLIES[level]!.bellFrom && slide <= RALLIES[level]!.bellTo;
};
/** A setting the controls can reach that rings the bell. */
function solution(level: number): { height: number; ball: number } | null {
  const rally = RALLIES[level]!;
  if (rally.fixedHeight) {
    const ball = BALL_RACK.find((kg) => rings(level, rally.fixedHeight!, kg));
    return ball ? { height: rally.fixedHeight, ball } : null;
  }
  for (let i = 5; i <= 75; i += 1) if (rings(level, i / 50, 0.2)) return { height: i / 50, ball: 0.2 };
  return null;
}
/** Presses the keys until the setting is right, then releases. */
const player = (want: { height: number; ball: number }) => (_t: number, s: RallyState) => {
  if (s.released) return {};
  if (Math.abs(s.height - want.height) > 0.001) return { press: [s.height < want.height ? "up" : "down"] };
  if (s.ball !== want.ball) return { press: [s.ball < want.ball ? "heavier" : "lighter"] };
  return { press: ["go"] };
};

describe("Domino Rally", () => {
  it("turns height into speed and shares momentum along the chain", () => {
    expect(runRally(0, 0.5, 0.2).ballSpeed).toBeCloseTo(Math.sqrt(2 * STANDARD_GRAVITY * 0.5), 12);
    expect(runRally(0, 0.5, 0.2).blockSpeed).toBeCloseTo(0.95 * runRally(0, 0.5, 0.2).ballSpeed, 12);
    expect(RALLIES).toHaveLength(10);
  });

  it.each(RALLIES.map((rally, level) => [level + 1, rally.title, level] as const))("rally %i (%s) can be won with the keys", (_n, _title, level) => {
    const want = solution(level)!;
    expect(want).not.toBeNull();
    const result = runArcadeLevel(dominoRally, level, player(want), 20);
    expect(result.verdict.status, result.verdict.message).toBe("won");
  });

  it("falls short from too low and overshoots from too high", () => {
    expect(runArcadeLevel(dominoRally, 0, player({ height: 0.1, ball: 0.2 }), 20).verdict.message).toMatch(/short of the bell/);
    expect(runArcadeLevel(dominoRally, 0, player({ height: 1.5, ball: 0.2 }), 20).verdict.message).toMatch(/past the bell/);
  });

  it("carries the ball up the ramp with a drag, and picks balls from the rack by tapping", () => {
    const drag = stepRally(createRally(0), { ...idle, pointer: { x: 200, y: FLOOR_Y - 0.8 * PX_PER_M, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(drag.height).toBeCloseTo(0.8, 2);
    const tap = stepRally(createRally(2), { ...idle, pointer: { x: 110 + 6 * 105, y: 505, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 2);
    expect(tap.ball).toBe(BALL_RACK[6]);
  });
});
