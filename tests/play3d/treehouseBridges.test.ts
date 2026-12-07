import { describe, expect, it } from "vitest";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/play3d/arcadeTypes";
import { BRIDGE_SITES, createBridge, pegIndex, pegsOf, referenceDesign, stepBridge, testBridge, treehouseBridges, type BridgeState } from "../../src/features/games3d/treehouse-bridges/rules";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };

describe("Treehouse Bridges", () => {
  const best = (level: number) => [false, true].map((flip) => referenceDesign(level, flip)).sort((a, b) => Math.max(...testBridge(level, a).worst) - Math.max(...testBridge(level, b).worst))[0]!;

  /** Moves the keyboard cursor peg by peg and ties each stick with two Space presses, then tests. */
  const builder = (level: number, sticks: readonly (readonly [number, number])[]) => {
    const pegs = pegsOf(level);
    const targets = sticks.flatMap(([a, b]) => [a, b]);
    return (_t: number, state: BridgeState): ArcadePlanStep => {
      if (state.phase !== "building") return {};
      const tied = state.sticks.length * 2 + (state.picked === null ? 0 : 1);
      const goal = targets[tied];
      if (goal === undefined) return { press: ["test"] };
      const here = pegs[state.cursor]!;
      const there = pegs[goal]!;
      if (there.col !== here.col) return { press: [there.col > here.col ? "right" : "left"] };
      if (there.row !== here.row) return { press: [there.row > here.row ? "up" : "down"] };
      return { press: ["pick"] };
    };
  };

  it("a triangulated bridge carries the squirrels on every site, built with the keys", () => {
    BRIDGE_SITES.forEach((site, level) => {
      const design = best(level);
      expect(design.length, site.id).toBeLessThanOrEqual(site.sticks);
      const result = runArcadeLevel(treehouseBridges, level, builder(level, design), 400);
      won(result, site.id);
    });
  });

  it("a deck alone folds, a missing deck stick leaves a hole, and the mirrored diagonals buckle for the family", () => {
    const deck = Array.from({ length: 4 }, (_, col) => [pegIndex(1, col, 0), pegIndex(1, col + 1, 0)] as [number, number]);
    expect(testBridge(1, deck).problem).toMatch(/folds/);
    expect(testBridge(1, deck.slice(1)).problem).toMatch(/hole in the deck/);
    const family = BRIDGE_SITES.findIndex((s) => s.id === "squirrel-family");
    const mirrored = testBridge(family, referenceDesign(family, true));
    expect(mirrored.ok).toBe(false);
    expect(mirrored.problem).toMatch(/buckled/);
  });

  it("taps tie sticks, refuse ones that are too long, and a tap on a stick takes it back", () => {
    let state = createBridge(0);
    const tap = (peg: number) => {
      const pegs = pegsOf(0);
      const p = pegs[peg]!;
      const scale = Math.min(200, 600 / (BRIDGE_SITES[0]!.bays * 0.5));
      const left = 480 - (BRIDGE_SITES[0]!.bays * 0.5 * scale) / 2;
      state = stepBridge(state, { ...idle, pointer: { x: left + p.x * scale, y: 330 - p.y * scale, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
      state = stepBridge(state, { ...idle, pointer: { x: left + p.x * scale, y: 330 - p.y * scale, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    };
    tap(pegIndex(0, 0, 0));
    tap(pegIndex(0, 1, 0));
    expect(state.sticks.length).toBe(1);
    tap(pegIndex(0, 0, 0));
    tap(pegIndex(0, 2, 0));
    expect(state.sticks.length).toBe(1);
    expect(state.message).toMatch(/Too far apart/);
    // Tap the middle of the first stick to remove it.
    state = stepBridge(state, { ...idle, pointer: { x: 480 - 100 + 50, y: 330, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.sticks.length).toBe(0);
  });

  it("three failed tests lose", () => {
    const result = runArcadeLevel(treehouseBridges, 0, (_t, s) => (s.phase === "building" ? { press: ["test"] } : {}), 60);
    expect(result.verdict.status).toBe("lost");
  });
});

