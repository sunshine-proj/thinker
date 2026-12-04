import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/arcade/arcadeTypes";
import { PUFF_IMPULSE, RINKS, createRink, spaceHockey, stepRink, toStage, type HockeyState } from "../../src/features/games3d/space-hockey/rules";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };

/** A simple autopilot using the keys: push off if there is a sled, puff toward each star, then brake in the goal. */
function pilot(level: number, pushes: number) {
  const rink = RINKS[level]!;
  const kick = PUFF_IMPULSE / rink.massKg;
  return (_t: number, s: HockeyState) => {
    if (rink.sled && s.pushes < pushes) return { press: ["push"] };
    const target = rink.gates[s.next] ?? rink.goalAt;
    const dx = target.x - s.x;
    const dy = target.y - s.y;
    const distance = Math.hypot(dx, dy);
    const speed = s.next >= rink.gates.length ? Math.min(1.5, distance * 0.6) : 1.5;
    const want = { x: distance ? (dx / distance) * speed : 0, y: distance ? (dy / distance) * speed : 0 };
    const press: string[] = [];
    if (want.x - s.vx > kick * 0.75) press.push("right");
    if (s.vx - want.x > kick * 0.75) press.push("left");
    if (want.y - s.vy > kick * 0.75) press.push("up");
    if (s.vy - want.y > kick * 0.75) press.push("down");
    return { press };
  };
}

describe("Space Hockey", () => {
  it.each(RINKS.map((rink, level) => [level + 1, rink.title, level] as const))("rink %i (%s) can be won with the keys", (_n, _title, level) => {
    const result = runArcadeLevel(spaceHockey, level, pilot(level, 3 - (level === 11 ? 1 : 0)), 150);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.state.puffs).toBeGreaterThanOrEqual(0);
  });

  it("never braking hits the wall, and pushing off too hard wrecks the sled", () => {
    const wall = runArcadeLevel(spaceHockey, 0, (t) => ({ press: t < 0.1 ? ["right"] : [] }), 150);
    expect(wall.verdict.message).toMatch(/hit the wall/);
    const sledLevel = RINKS.findIndex((rink) => rink.sled);
    const wreck = runArcadeLevel(spaceHockey, sledLevel, (_t, s) => ({ press: s.pushes < 6 ? ["push"] : [] }), 150);
    expect(wreck.verdict.status).toBe("lost");
  });

  it("shares each push equally and oppositely", () => {
    const level = RINKS.findIndex((rink) => rink.sled);
    const state = stepRink(createRink(level), { ...idle, pressed: new Set(["push"]) }, 1 / 60, level);
    expect(RINKS[level]!.massKg * state.vx).toBeCloseTo(-RINKS[level]!.sled!.massKg * state.sled!.vx, 12);
  });

  it("a tap puffs the puck towards the finger with one impulse", () => {
    const start = createRink(0);
    const state = stepRink(start, { ...idle, pointer: { ...toStage(start.x + 3, start.y + 4), down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.vx).toBeCloseTo((0.6 * PUFF_IMPULSE) / RINKS[0]!.massKg, 12);
    expect(state.vy).toBeCloseTo((0.8 * PUFF_IMPULSE) / RINKS[0]!.massKg, 12);
  });
});
