import { describe, expect, it } from "vitest";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/arcade/arcadeTypes";
import { runGame3DLevel, type PlanStep3D } from "../../src/game-engine/play3d/model";
import type { Input3D } from "../../src/game-engine/play3d/types";
import {
  AIM_STEP,
  FIXED_STEP,
  GRAB_RADIUS,
  MAX_SPEED,
  aimLineLength,
  aimPath,
  createGolf,
  golfVerdict,
  guessAnswer,
  miniGolf,
  playShot,
  scoreName,
  stepGolf,
  type GolfState,
} from "../../src/features/games3d/mini-golf/game";
import { COURSE_BOUNDS, GOLF_HOLES, golfHoleOf, strokeLimit } from "../../src/features/games3d/mini-golf/holes";
import { sampleTerrain, surfaceAt } from "../../src/physics/mechanics/miniGolf";

const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });
const hole = (id: string) => GOLF_HOLES.findIndex((candidate) => candidate.id === id);

/** Shots per hole: [degrees turned from "straight at the flag", speed in m/s, fixed step at which to putt]. */
const SHOTS: Readonly<Record<string, readonly (readonly [number, number, number])[]>> = {
  "straight-shot": [[0, 2.3, 270]],
  "bank-shot": [[-51, 3.9, 270]],
  "ice-rink": [[0, 2, 270]],
  "sand-trap": [[39, 3.7, 270]],
  hillside: [[-11, 3.1, 270]],
  "the-bowl": [[0, 3, 270]],
  "moon-hole": [[0, 1.2, 270]],
  "water-hazard": [[0, 3, 270]],
  "pinball-alley": [[36, 3.5, 270], [-112, 3.6, 806]],
  "grand-tour": [[59, 3.2, 270]],
  "the-volcano": [[0, 2.9, 270]],
  terraces: [[0, 3.3, 270]],
  windmill: [[-56, 3.9, 270]],
  "sliding-gate": [[0, 3.9, 270]],
  "banked-turn": [[-90, 2.2, 270], [-130, 4, 748], [0, 2, 1337]],
  "crater-field": [[-3, 1.7, 270]],
  "frozen-lake": [[-41, 4, 270], [0, 1.4, 915]],
  "grand-finale": [[10, 3.5, 270]],
};

/** Presses the aim and power keys exactly as a player would, waits for the moment, then putts. */
const golfer = (level: number) => (_time: number, state: GolfState): PlanStep3D => {
  if (state.phase !== "aim") return {};
  const shot = SHOTS[GOLF_HOLES[level]!.id]![state.strokes];
  if (!shot) return {};
  const [turn, speed, tick] = shot;
  const { course } = golfHoleOf(level);
  let target = Math.atan2(course.hole.y - state.ball.y, course.hole.x - state.ball.x);
  for (let i = 0; i < Math.abs(turn); i += 1) target += turn < 0 ? -AIM_STEP : AIM_STEP;
  const keys: string[] = [];
  if (Math.abs(state.angle - target) > AIM_STEP / 2) keys.push(state.angle < target ? "right" : "left");
  if (Math.abs(state.speed - speed) > 0.025) keys.push(state.speed < speed ? "harder" : "softer");
  if (keys.length === 0 && state.ticks >= tick) keys.push("putt");
  return { press: keys };
};

describe("Mini Golf holes", () => {
  it("has 18 holes, each with its tee and cup on dry ground inside the course", () => {
    expect(GOLF_HOLES).toHaveLength(18);
    expect(new Set(GOLF_HOLES.map((h) => h.id)).size).toBe(18);
    for (const { id, tee, course, par, hint } of GOLF_HOLES) {
      for (const point of [tee, course.hole]) {
        expect(point.x > COURSE_BOUNDS.x0 && point.x < COURSE_BOUNDS.x1 && point.y > COURSE_BOUNDS.y0 && point.y < COURSE_BOUNDS.y1, id).toBe(true);
        expect(surfaceAt(course, point.x, point.y), id).not.toBe("water");
      }
      expect(par).toBeGreaterThanOrEqual(2);
      expect(hint.length).toBeGreaterThan(10);
    }
  });

  it("keeps the first ten holes in Mini Golf Planet's order, so saved results carry over", () => {
    expect(GOLF_HOLES.slice(0, 10).map((h) => h.id)).toEqual(["straight-shot", "bank-shot", "ice-rink", "sand-trap", "hillside", "the-bowl", "moon-hole", "water-hazard", "pinball-alley", "grand-tour"]);
  });

  it.each(GOLF_HOLES.map((h, level) => [level + 1, h.id, level] as const))("hole %i (%s) can be holed within par using the keys", (_number, _id, level) => {
    const result = runGame3DLevel(miniGolf, level, golfer(level), 200);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.state.strokes).toBeLessThanOrEqual(golfHoleOf(level).par);
  });

  it("can be lost on every hole by running out of strokes", () => {
    GOLF_HOLES.forEach((_hole, level) => {
      const spent: GolfState = { ...createGolf(level), strokes: strokeLimit(golfHoleOf(level)) };
      expect(golfVerdict(spent, level).status).toBe("lost");
    });
    const flub = runGame3DLevel(miniGolf, 0, (_t, s) => (s.phase !== "aim" ? {} : { press: s.speed > 0.1 ? ["softer"] : ["putt"] }), 400);
    expect(flub.verdict.status).toBe("lost");
  });
});

describe("Mini Golf rules", () => {
  it("pull back from the ball and let go to putt; letting go on the ball cancels", () => {
    const start = createGolf(0);
    const grab = { x: start.ball.x + 0.1, y: start.ball.y };
    expect(miniGolf.claimsPointer(start, grab)).toBe(true);
    expect(miniGolf.claimsPointer(start, { x: start.ball.x + GRAB_RADIUS + 0.1, y: start.ball.y })).toBe(false);
    const down = stepGolf(start, { ...press(POINTER_DOWN), pointer: { ground: grab, down: true, claimed: true } }, FIXED_STEP, 0);
    const pulled = stepGolf(down, { ...idle, pointer: { ground: { x: start.ball.x - 0.6, y: start.ball.y }, down: true, claimed: true } }, FIXED_STEP, 0);
    expect(pulled.angle).toBeCloseTo(0, 9);
    expect(pulled.speed).toBeCloseTo(3, 9);
    // The camera keeps looking the same way while the player drags.
    expect(pulled.viewHeading).toBe(start.viewHeading);
    const released = stepGolf(pulled, { ...press(POINTER_UP), pointer: { ground: { x: start.ball.x - 0.6, y: start.ball.y }, down: false, claimed: true } }, FIXED_STEP, 0);
    expect(released.phase).toBe("rolling");
    expect(released.ball.vx).toBeCloseTo(3, 9);
    const far = stepGolf(down, { ...idle, pointer: { ground: { x: -50, y: start.ball.y }, down: true, claimed: true } }, FIXED_STEP, 0);
    expect(far.speed).toBe(MAX_SPEED);
    const cancelled = stepGolf(pulled, { ...press(POINTER_UP), pointer: { ground: null, down: false, claimed: true } }, FIXED_STEP, 0);
    expect(cancelled.phase).toBe("aim");
    expect(cancelled.strokes).toBe(0);
  });

  it("a water shot costs a stroke and puts the ball back", () => {
    const level = hole("water-hazard");
    const pond = golfHoleOf(level);
    let state: GolfState = { ...createGolf(level), angle: Math.atan2(-1, 1), speed: 3 };
    state = stepGolf(state, press("putt"), FIXED_STEP, level);
    for (let i = 0; i < 600 && state.phase === "rolling"; i += 1) state = stepGolf(state, idle, FIXED_STEP, level);
    expect(state.strokes).toBe(2);
    expect(state.ball.x).toBe(pond.tee.x);
    expect(state.message).toMatch(/Splash/);
    expect(state.events.some((event) => event.effect === "splash" && event.at)).toBe(true);
  });

  it("the windmill knocks a ball resting in its way without costing a stroke", () => {
    const level = hole("windmill");
    let state: GolfState = { ...createGolf(level), ball: { x: 4.8 + 0.45, y: 2.9, vx: 0, vy: 0 } };
    for (let i = 0; i < 600 && state.phase === "aim"; i += 1) state = stepGolf(state, idle, FIXED_STEP, level);
    expect(state.phase).toBe("rolling");
    expect(state.strokes).toBe(0);
  });

  it("the same putt rolls about six times further on the Moon", () => {
    const start = { x: 1.2, y: 2.9 };
    const earth = playShot(0, start, 0, 0.8).rest.x - start.x;
    const lunar = playShot(hole("moon-hole"), start, 0, 0.8).rest.x - start.x;
    expect(lunar / earth).toBeCloseTo(9.80665 / 1.62, 0);
  });

  it("scores against par, with a bonus star for a good guess", () => {
    const sunk = (strokes: number): GolfState => ({ ...createGolf(0), phase: "sunk", strokes });
    expect([1, 2, 3].map((n) => miniGolf.stars(sunk(n), 0, false))).toEqual([3, 2, 1]);
    expect(miniGolf.stars(sunk(3), 0, true)).toBe(2);
    expect(miniGolf.stars(sunk(1), 0, true)).toBe(3);
    expect(scoreName(-1)).toBe("1 under par");
    expect(scoreName(0)).toBe("level par");
    expect(scoreName(2)).toBe("2 over par");
    expect(miniGolf.worthReplaying?.(sunk(1), 0)).toBe(true);
    expect(miniGolf.worthReplaying?.(sunk(2), 0)).toBe(false);
    expect(miniGolf.guess!.answer(createGolf(0), 0)).toEqual(guessAnswer(0));
  });

  it("shows a shorter aim line on later holes, and none while the ball rolls", () => {
    expect(aimLineLength(0)).toBeGreaterThan(aimLineLength(8));
    expect(aimLineLength(17)).toBe(0.5);
    const length = (level: number) => {
      const path = aimPath({ ...createGolf(level), speed: 3 }, level);
      return path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i]!.x, p.y - path[i]!.y), 0);
    };
    expect(length(0)).toBeLessThan(aimLineLength(0) + 0.1);
    expect(length(17)).toBeLessThan(0.6);
    expect(aimPath({ ...createGolf(0), phase: "rolling" }, 0)).toEqual([]);
  });

  it("teaches the controls on the first hole only, and describes and explains every hole in words", () => {
    expect(miniGolf.controlHint?.(createGolf(0), 0)?.text).toMatch(/drag back/);
    expect(miniGolf.controlHint?.(createGolf(1), 1)).toBeNull();
    expect(miniGolf.controlHint?.({ ...createGolf(0), strokes: 1 }, 0)).toBeNull();
    GOLF_HOLES.forEach((h, level) => {
      const state = createGolf(level);
      expect(miniGolf.describe(state, level)).toMatch(/metres from the cup/);
      expect(miniGolf.scienceView(state, level).length).toBeGreaterThan(4);
      expect(miniGolf.science.explain(state, level).length).toBeGreaterThan(4);
      expect(miniGolf.hint?.(level)).toBe(h.hint);
      const focus = miniGolf.focus(state, level);
      expect(focus.target.height).toBeCloseTo(sampleTerrain(h.course, h.tee.x, h.tee.y).height, 12);
      expect(focus.moving).toBe(false);
    });
  });
});
