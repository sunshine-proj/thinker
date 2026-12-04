import { describe, expect, it } from "vitest";
import { ARENAS } from "../../src/features/games3d/space-duel/arenas";
import { CANDIDATES, FIXED_STEP, FUEL, FUEL_PER_BURN, aimPath, createDuel, fire, previewSeconds, restoreDuel, simulateShot, spaceDuel, stepDuel, thrust, type DuelState } from "../../src/features/games3d/space-duel/game";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/arcade/arcadeTypes";
import { runGame3DLevel, type PlanStep3D } from "../../src/game-engine/play3d/model";
import { POINTER_TAP, type Input3D, type MatchSetup } from "../../src/game-engine/play3d/types";

const idle: Input3D = { pointer: null, held: new Set(), pressed: new Set(), gesture: null, guess: null };
const press = (...ids: string[]): Input3D => ({ ...idle, pressed: new Set(ids) });
const match = (skill: MatchSetup["skill"] = "medium", opponent: MatchSetup["opponent"] = "computer"): MatchSetup => ({ opponent, skill, arena: 0 });

function until(state: DuelState, done: (s: DuelState) => boolean, limit = 30_000) {
  let current = state;
  for (let i = 0; i < limit && !done(current); i += 1) current = stepDuel(current, idle, FIXED_STEP);
  return current;
}

/** Looks for a hit with the game's own physics, then enters it with the keys only. */
function marksman() {
  let planned: { turns: number; choice: { heading: number; speed: number } | null } = { turns: -1, choice: null };
  return (_time: number, state: DuelState): PlanStep3D => {
    if (state.phase !== "aim" || state.turn !== 0) return {};
    if (planned.turns !== state.turns) {
      planned = { turns: state.turns, choice: CANDIDATES.find((c) => simulateShot(state, c.heading, c.speed).hit === 1) ?? null };
    }
    if (!planned.choice) return { press: ["coast"] };
    const ship = state.ships[0];
    const turn = ((planned.choice.heading - ship.heading + 540) % 360) - 180;
    if (turn !== 0) return { press: [turn > 0 ? "turn-left" : "turn-right"] };
    if (ship.speed !== planned.choice.speed) return { press: [ship.speed < planned.choice.speed ? "harder" : "softer"] };
    return { press: ["fire"] };
  };
}

/** Fires straight away from the enemy every turn. */
const wasteful = (_time: number, state: DuelState): PlanStep3D => {
  if (state.phase !== "aim" || state.turn !== 0) return {};
  if (state.ships[0].heading !== 180) return { press: ["turn-left"] };
  return { press: ["fire"] };
};

describe("Space Duel levels", () => {
  it.each(ARENAS.map((arena, level) => [level + 1, arena.title, level] as const))("level %i (%s) can be won with the keys", (_n, _title, level) => {
    const result = runGame3DLevel(spaceDuel, level, marksman(), 900);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.state.ships[1].health).toBe(0);
  }, 60_000);

  it("every level can be lost: wasted shells, a crash or return fire", () => {
    ARENAS.forEach((arena, level) => {
      const result = runGame3DLevel(spaceDuel, level, wasteful, 900);
      expect(result.verdict.status, `${arena.title}: ${result.verdict.message}`).toBe("lost");
    });
  }, 120_000);
});

describe("Space Duel rules", () => {
  it("pull back from the ship to fire; tap to turn towards a point", () => {
    const start = createDuel(0);
    const ship = start.ships[0];
    expect(spaceDuel.claimsPointer(start, ship)).toBe(true);
    expect(spaceDuel.claimsPointer(start, { x: ship.x + 20, y: ship.y })).toBe(false);
    const tapped = stepDuel(start, { ...press(POINTER_TAP), pointer: { ground: { x: ship.x, y: ship.y + 20 }, down: false, claimed: false } }, FIXED_STEP);
    expect(tapped.ships[0].heading).toBe(90);
    const down = stepDuel(start, { ...press(POINTER_DOWN), pointer: { ground: ship, down: true, claimed: true } }, FIXED_STEP);
    const back = { x: ship.x - 10, y: ship.y };
    const pulled = stepDuel(down, { ...idle, pointer: { ground: back, down: true, claimed: true } }, FIXED_STEP);
    expect(pulled.ships[0]).toMatchObject({ heading: 0, speed: 12 });
    expect(stepDuel(pulled, { ...press(POINTER_UP), pointer: { ground: back, down: false, claimed: true } }, FIXED_STEP).phase).toBe("running");
  });

  it("thrust uses fuel, changes speed and releases a held station; fuel runs out", () => {
    let state = thrust(createDuel(0));
    expect(state.ships[0]).toMatchObject({ fuel: FUEL - FUEL_PER_BURN, motion: "drift" });
    expect(state.ships[0].vx).toBeGreaterThan(0);
    for (let i = 0; i < 20; i += 1) state = thrust(state);
    expect(state.ships[0].fuel).toBe(0);
    expect(spaceDuel.available!(state, "thrust")).toBe(false);
    // With no thrust the ship keeps its velocity in empty space.
    const after = until(stepDuel(state, press("coast"), FIXED_STEP), (s) => s.phase === "aim");
    expect(after.ships[0].vx).toBeCloseTo(state.ships[0].vx, 10);
    expect(after.ships[0].x).toBeGreaterThan(state.ships[0].x);
  });

  it("recoil pushes a free ship backwards", () => {
    const fired = fire(createDuel(1), 0, 20);
    expect(fired.ships[0].vx).toBeLessThan(0);
    expect(fire(createDuel(0), 0, 20).ships[0].vx).toBe(0);
  });

  it("shows less of the path on later levels", () => {
    expect(previewSeconds(0, false)).toBeGreaterThan(previewSeconds(9, false));
    expect(aimPath(createDuel(0), 0).length).toBeGreaterThan(5);
  });
});

describe("Space Duel matches", () => {
  it("the computer fires back and a hard one hits within a few turns", () => {
    let state = createDuel(0, match("hard"));
    for (let turn = 0; turn < 4 && state.phase !== "done" && state.ships[0].health === 100; turn += 1) {
      state = until(fire(state, 180, 20), (s) => s.phase === "done" || (s.phase === "aim" && s.turn === 0));
    }
    expect(state.ships[0].health).toBeLessThan(100);
  }, 60_000);

  it("two players take turns; a saved match restores", () => {
    const state = until(fire(createDuel(0, match("easy", "player")), 180, 20), (s) => s.phase === "aim");
    expect(state.turn).toBe(1);
    expect(restoreDuel(JSON.parse(JSON.stringify(state)))).toMatchObject({ turn: 1, shots: 1 });
    expect(restoreDuel({ ...state, ships: [] })).toBeNull();
    expect(restoreDuel(createDuel(0))).toBeNull();
  });
});
