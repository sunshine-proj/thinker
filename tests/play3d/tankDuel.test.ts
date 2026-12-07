import { describe, expect, it } from "vitest";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/play3d/arcadeTypes";
import { runGame3DLevel, type PlanStep3D } from "../../src/game-engine/play3d/model";
import type { Input3D, MatchSetup } from "../../src/game-engine/play3d/types";
import { BATTLEFIELDS, WORLDS } from "../../src/features/games3d/tank-duel/fields";
import {
  FIXED_STEP,
  FULL_HEALTH,
  SHELLS,
  aimLineLength,
  aimPath,
  airOf,
  createTanks,
  fire,
  restoreTanks,
  simulateShot,
  stepTanks,
  stockLeft,
  tankDuel,
  tankVerdict,
  type TankState,
} from "../../src/features/games3d/tank-duel/game";
import { soilVolume } from "../../src/physics/mechanics/artillery";
import { findArcadeGame } from "../../src/data/games/arcadeCatalog";
import { isStickerEarned, summarizeArcadeGame } from "../../src/game-engine/progression/arcadeProgress";

const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });
const match = (skill: MatchSetup["skill"] = "medium", opponent: MatchSetup["opponent"] = "computer"): MatchSetup => ({ opponent, skill, arena: 0 });

/** Two winning shots per level: [barrel degrees, power m/s]. */
const SHOTS: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  "field-1": [[45, 30], [45, 29.5]],
  "field-2": [[45, 27.5], [45, 27]],
  "field-3": [[45, 11], [35, 11]],
  "field-4": [[45, 34], [45, 33.5]],
  "field-5": [[45, 30], [45, 30.5]],
  "field-6": [[45, 16], [45, 16]],
  "field-7": [[45, 28.5], [45, 28.5]],
  "field-8": [[45, 27], [45, 27]],
  "field-9": [[45, 11], [45, 11]],
  "field-10": [[45, 16.5], [55, 17]],
  "field-11": [[45, 14.5], [45, 18], [45, 21]],
  "field-12": [[35, 20], [56, 20]],
};

const gunner = (level: number) => (_time: number, state: TankState): PlanStep3D => {
  if (state.phase !== "aim" || state.turn !== 0) return {};
  const tank = state.tanks[0];
  const shot = SHOTS[BATTLEFIELDS[level]!.id]![tank.used.reduce((a, b) => a + b, 0)];
  if (!shot) return {};
  const keys: string[] = [];
  if (tank.angle !== shot[0]) keys.push(tank.angle < shot[0] ? "angle-up" : "angle-down");
  if (tank.power !== shot[1]) keys.push(tank.power < shot[1] ? "harder" : "softer");
  if (keys.length === 0) keys.push("fire");
  return { press: keys };
};

/** Fires wildly long every turn. */
const wild = (_time: number, state: TankState): PlanStep3D => {
  if (state.phase !== "aim" || state.turn !== 0) return {};
  return { press: state.tanks[0].power < 45 ? ["harder"] : ["fire"] };
};

function until(state: TankState, done: (s: TankState) => boolean, limit = 20_000) {
  let current = state;
  for (let i = 0; i < limit && !done(current); i += 1) current = stepTanks(current, idle, FIXED_STEP);
  return current;
}

describe("Tank Duel levels", () => {
  it("keeps the ten battlefields of the 2D game, in order", () => {
    expect(BATTLEFIELDS.slice(0, 10).map((field) => field.title)).toEqual(["Training field", "Windy valley", "Moon base", "Headwind", "Tall hill", "Mars dunes", "Deep canyon", "Stormy ridge", "Moon canyon", "Grand battle"]);
    expect(SHELLS.length).toBeGreaterThanOrEqual(3);
  });

  it.each(BATTLEFIELDS.map((field, level) => [level + 1, field.title, level] as const))("level %i (%s) can be won with the keys", (_n, _title, level) => {
    const result = runGame3DLevel(tankDuel, level, gunner(level), 300);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    if (!BATTLEFIELDS[level]!.practice) expect(result.state.tanks[1].health).toBe(0);
    else expect(result.state.tanks[1].health).toBe(100);
  });

  it("every level can be lost: the red tank or the shell supply gets you", () => {
    BATTLEFIELDS.forEach((field, level) => {
      const result = runGame3DLevel(tankDuel, level, wild, 900);
      expect(result.verdict.status, `${field.title}: ${result.verdict.message}`).toBe("lost");
    });
  });
});

describe("Tank Duel rules", () => {
  it("pull back from the tank to aim and fire; keys stay inside their limits", () => {
    const start = createTanks(0);
    const tank = start.tanks[0];
    const grab = { x: tank.x, y: tank.y + 1.3 };
    expect(tankDuel.claimsPointer(start, grab)).toBe(true);
    expect(tankDuel.claimsPointer(start, { x: tank.x + 30, y: tank.y })).toBe(false);
    const down = stepTanks(start, { ...press(POINTER_DOWN), pointer: { ground: grab, down: true, claimed: true } }, FIXED_STEP);
    const back = { x: tank.x - 8, y: grab.y - 8 };
    const pulled = stepTanks(down, { ...idle, pointer: { ground: back, down: true, claimed: true } }, FIXED_STEP);
    expect(pulled.tanks[0].angle).toBe(45);
    expect(pulled.tanks[0].power).toBeCloseTo(Math.hypot(8, 8) * 2.5, 0);
    const fired = stepTanks(pulled, { ...press(POINTER_UP), pointer: { ground: back, down: false, claimed: true } }, FIXED_STEP);
    expect(fired.phase).toBe("flying");
    let state = start;
    for (let i = 0; i < 80; i += 1) state = stepTanks(state, press("angle-up", "harder"), FIXED_STEP);
    expect(state.tanks[0]).toMatchObject({ angle: 88, power: 45 });
  });

  it("cycles shells, skipping empty ones", () => {
    let state = createTanks(0);
    state = stepTanks(state, press("shell"), FIXED_STEP);
    expect(state.tanks[0].shell).toBe(1);
    expect(state.tanks[0].power).toBeLessThanOrEqual(SHELLS[1]!.maxPower);
    const spent = { ...state, tanks: [{ ...state.tanks[0], shell: 0, used: [0, 3, 2, 0] }, state.tanks[1]] as TankState["tanks"] };
    expect(stockLeft(spent.tanks[0], 1)).toBe(0);
    expect(stepTanks(spent, press("shell"), FIXED_STEP).tanks[0].shell).toBe(3);
  });

  it("craters the ground, keeps the soil that slides, drops the tanks and passes the turn", () => {
    const state = fire(createTanks(0), 45, 18);
    const settled = until(state, (s) => s.phase === "aim");
    expect(settled.turn).toBe(1);
    expect(soilVolume(settled.ground)).toBeLessThan(soilVolume(state.ground));
    expect(settled.message).toMatch(/Missed by \d+ m: too short/);
  });

  it("wind only acts through air: none on the Moon, little on Mars", () => {
    expect(airOf(BATTLEFIELDS[2]!, SHELLS[0]!).drag).toBe(0);
    expect(airOf(BATTLEFIELDS[5]!, SHELLS[0]!).drag).toBeLessThan(airOf(BATTLEFIELDS[0]!, SHELLS[0]!).drag / 30);
    expect(WORLDS.moon.gravity).toBeLessThan(WORLDS.earth.gravity / 5);
    const calm = createTanks(0);
    const windy = { ...calm, field: 1 };
    expect(simulateShot(windy, 45, 25).x).toBeGreaterThan(simulateShot(calm, 45, 25).x);
  });

  it("shows a shorter aim line on later levels", () => {
    expect(aimLineLength(0, false)).toBeGreaterThan(aimLineLength(9, false));
    expect(aimPath(createTanks(0), 0).length).toBeGreaterThan(5);
    expect(aimPath({ ...createTanks(0), turn: 1 }, 0)).toEqual([]);
  });
});

describe("Tank Duel matches", () => {
  it("the computer takes its turn and ranges in; harder computers do at least as well", () => {
    const damage = (skill: MatchSetup["skill"]) => {
      let state = createTanks(0, match(skill));
      for (let turn = 0; turn < 3 && state.phase !== "done"; turn += 1) {
        state = fire(state, 45, 45);
        state = until(state, (s) => s.phase === "done" || (s.phase === "aim" && s.turn === 0));
      }
      return FULL_HEALTH - state.tanks[0].health;
    };
    expect(damage("hard")).toBeGreaterThan(0);
    expect(damage("hard")).toBeGreaterThanOrEqual(damage("easy"));
  });

  it("two players take turns; a saved match restores", () => {
    let state = createTanks(0, match("easy", "player"));
    state = until(fire(state, 45, 18), (s) => s.phase === "aim");
    expect(state.turn).toBe(1);
    expect(tankDuel.available!(state, "fire")).toBe(true);
    expect(tankDuel.pills!(state, 0)[1]).toMatch(/Player 2's turn/);
    expect(restoreTanks(JSON.parse(JSON.stringify(state)))).toMatchObject({ turn: 1, shots: 1 });
    expect(restoreTanks({ ...state, ground: null })).toBeNull();
    expect(restoreTanks(createTanks(0))).toBeNull();
  });

  it("a shell that knocks out both tanks loses for whoever fired it", () => {
    const base = createTanks(0, match());
    const state: TankState = { ...base, phase: "settling", tanks: [{ ...base.tanks[0], health: 0 }, { ...base.tanks[1], health: 0 }] };
    const done = until(state, (s) => s.phase === "done");
    expect(done.winner).toBe(1);
    expect(tankVerdict(done).status).toBe("lost");
  });

  it("keeps the old Tank Duel's id, levels and stickers, so saved progress carries over", () => {
    const entry = findArcadeGame("tank-duel")!;
    expect(entry).toMatchObject({ engine: "3d", levelCount: 12, path: "/games/tank-duel" });
    expect(entry.stickers.map((sticker) => sticker.id)).toEqual(["first-win", "halfway", "all-clear", "star-collector"]);
    const old = Array.from({ length: 10 }, (_, i) => ({ gameId: `tank-duel@${i + 1}`, score: 300, difficulty: "Beginner" as const, completionStatus: "completed" as const, completedAt: "2026-11-01T00:00:00.000Z", stars: 3, maxStars: 3 }));
    const progress = summarizeArcadeGame(old, "tank-duel", 10);
    expect(entry.stickers.every((sticker) => isStickerEarned(sticker.rule, progress))).toBe(true);
  });
});
