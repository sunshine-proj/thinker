import { describe, expect, it } from "vitest";
import { COURSES } from "../../src/features/games3d/magnetic-pull/courses";
import { FIXED_STEP, HOLD_DELAY, canMove, createPull, magneticPull, stepPull, type PullState } from "../../src/features/games3d/magnetic-pull/game";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/play3d/arcadeTypes";
import { runGame3DLevel, type PlanStep3D } from "../../src/game-engine/play3d/model";
import type { Input3D } from "../../src/game-engine/play3d/types";
import PLANS from "./magneticPullPlans.json";

const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });

/**
 * A recorded run: [magnet (-1 none, -2 - i to only move magnet i), switch pole, move key, ticks]. Replayed purely
 * through key presses and held keys.
 */
function replay(plan: readonly (readonly (number | string)[])[]) {
  let op = 0;
  let tick = 0;
  return (_time: number, state: PullState): PlanStep3D => {
    const step = plan[op];
    if (!step) return {};
    const [magnet, flip, move, ticks] = step as [number, number, string, number];
    const keys: string[] = [];
    const held: string[] = move ? [move] : [];
    if (magnet >= 0) held.push("energise");
    if (tick === 0) {
      if (magnet >= 0) keys.push(`magnet-${magnet + 1}`);
      if (magnet <= -2) keys.push(`magnet-${-magnet - 1}`);
      if (flip) keys.push("flip");
      if (magnet >= -1 && !state.released) keys.push("release");
    }
    tick += 1;
    if (tick >= ticks) {
      op += 1;
      tick = 0;
    }
    return { press: keys, held };
  };
}

describe("Magnetic Pull courses", () => {
  it("has at least twenty courses", () => {
    expect(COURSES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(COURSES.map((course) => course.id)).size).toBe(COURSES.length);
  });

  it.each(COURSES.map((course, level) => [level + 1, course.title, level] as const))("course %i (%s) can be won with the keys", (_n, _title, level) => {
    const result = runGame3DLevel(magneticPull, level, replay(PLANS[level]!), 150);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.state.rings.every(Boolean)).toBe(true);
  });

  it("every course can be lost by letting go and doing nothing", () => {
    COURSES.forEach((course, level) => {
      let first = true;
      const result = runGame3DLevel(magneticPull, level, () => {
        const keys = first ? ["release"] : [];
        first = false;
        return { press: keys };
      }, 200);
      expect(result.verdict.status, `${course.title}: ${result.verdict.message}`).toBe("lost");
    });
  });
});

describe("Magnetic Pull controls", () => {
  const level = (id: string) => COURSES.findIndex((course) => course.id === id);
  const point = (state: PullState, i = 0, down = true) => ({ ground: { x: state.magnets[i]!.x, y: state.magnets[i]!.y }, down, claimed: true });

  it("holding a magnet energises it after a moment; a quick tap switches its pole instead", () => {
    const start = createPull(0);
    expect(magneticPull.claimsPointer(start, start.magnets[0]!)).toBe(true);
    let state = stepPull(start, { ...press(POINTER_DOWN), pointer: point(start) }, FIXED_STEP);
    expect(state.on).toBe(-1);
    const tapped = stepPull(state, { ...press(POINTER_UP), pointer: point(start, 0, false) }, FIXED_STEP);
    expect(tapped.magnets[0]!.pole).toBe("N");
    expect(tapped.released).toBe(false);
    for (let t = 0; t < HOLD_DELAY + 0.05; t += FIXED_STEP) state = stepPull(state, { ...idle, pointer: point(start) }, FIXED_STEP);
    expect(state.on).toBe(0);
    expect(state.released).toBe(true);
    expect(state.battery).toBeLessThan(start.battery);
    const let_go = stepPull(state, { ...press(POINTER_UP), pointer: point(start, 0, false) }, FIXED_STEP);
    expect(let_go.on).toBe(-1);
    expect(let_go.magnets[0]!.pole).toBe("S");
  });

  it("drags a magnet to place it, but only before the ball is let go", () => {
    const index = level("course-9");
    const start = createPull(index);
    let state = stepPull(start, { ...press(POINTER_DOWN), pointer: point(start) }, FIXED_STEP);
    state = stepPull(state, { ...idle, pointer: { ground: { x: 7, y: 4 }, down: true, claimed: true } }, FIXED_STEP);
    expect(state.magnets[0]).toMatchObject({ x: 7, y: 4 });
    expect(state.released).toBe(false);
    expect(canMove({ ...state, released: true }, 0)).toBe(false);
    expect(canMove(state, 1)).toBe(false);
    expect(canMove({ ...createPull(level("course-11")), released: true }, 0)).toBe(true);
  });

  it("a hot coil cuts out and recovers after cooling", () => {
    let state = createPull(level("course-12"));
    const held: Input3D = { ...idle, held: new Set(["energise"]) };
    for (let i = 0; i < 600 && !state.magnets[0]!.cutOut; i += 1) state = stepPull(state, held, FIXED_STEP);
    expect(state.magnets[0]!.cutOut).toBe(true);
    expect(stepPull(state, held, FIXED_STEP).on).toBe(-1);
    for (let i = 0; i < 2000 && state.magnets[0]!.cutOut; i += 1) state = stepPull(state, idle, FIXED_STEP);
    expect(state.magnets[0]!.heat).toBeLessThanOrEqual(0.5);
  });
});
