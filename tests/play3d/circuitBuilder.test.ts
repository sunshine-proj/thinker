import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/arcade/arcadeTypes";
import { socketPoints } from "../../src/game-engine/play3d/mechanics/circuit";
import { planToStage } from "../../src/game-engine/play3d/stageRules";
import { ATTEMPTS, BOARDS, circuitBuilder, createBuilder, judgeBoard, specOf, stepBuilder, traySpot, type BuilderState } from "../../src/features/games3d/circuit-builder/rules";

type Placed = readonly (string | null)[];
const series = ["r200", "r200", "r200", "r200", "r200", "r200", "r200", "r200"];
const SOLUTIONS: readonly Placed[] = [
  ["r100", "r200", "wire"],
  ["r100", "r300", "wire", null],
  ["r100", "r100", "r100", "r100"],
  ["r600", "r600", "wire", null],
  ["r100", null, "r100", "r100"],
  ["r200", null, "r100", "r100"],
  series.slice(0, 6),
  ["r100", null, "r240", "r240"],
  series.slice(0, 4),
  series,
];

/** With the keys: step to each socket, step to the part, place it; then switch on. */
const keys = (level: number, wanted: Placed) => (_t: number, s: BuilderState) => {
  const parts = specOf(level).parts;
  const socket = wanted.findIndex((id, i) => id !== s.build.placed[i]);
  if (socket < 0) return { press: ["test"] };
  if (s.build.slot !== socket) return { press: ["slot-next"] };
  if (parts[s.build.part]!.id !== wanted[socket]) return { press: ["part-next"] };
  return { press: ["place"] };
};

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };

describe("Circuit Builder", () => {
  it.each(BOARDS.map((board, level) => [level + 1, board.title, level] as const))("board %i (%s) is won with the keys", (_n, _title, level) => {
    const result = runArcadeLevel(circuitBuilder, level, keys(level, SOLUTIONS[level]!), 60);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.stars).toBe(3);
  });

  it("overheats a resistor that takes the whole voltage", () => {
    const naive = judgeBoard(2, ["r200", "r200", "wire", null]);
    expect(naive.ohms).toBeCloseTo(100, 9);
    expect(naive.outcome).toBe("overheated");
    expect(naive.hot).toEqual([0, 1]);
  });

  it("tells an open loop, a short and a wrong resistance apart", () => {
    expect(judgeBoard(1, ["r100", null, null, null]).outcome).toBe("open");
    expect(judgeBoard(1, ["wire", null, null, null]).outcome).toBe("open");
    expect(judgeBoard(0, ["r100", "r100", "r200"]).message).toMatch(/400 Ω/);
  });

  it("is lost after the last wrong try, and an unchanged circuit is not tried twice", () => {
    const wrong: Placed = ["r100", "r100", "r200"];
    let tries = 0;
    const result = runArcadeLevel(circuitBuilder, 0, (_t, s) => {
      if (s.build.placed.some((id, i) => id !== wrong[i])) return keys(0, wrong)(0, s);
      if (!s.judged) return { press: ["test"] };
      // Take the last part out and put it back for another try.
      tries += 1;
      return { press: ["place"] };
    }, 30);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.tries).toBe(ATTEMPTS);
    expect(tries).toBe(ATTEMPTS - 1);
  });

  it("takes a part from the tray and puts it into a tapped socket", () => {
    const spec = specOf(0);
    const tap = (point: { x: number; y: number }) => ({ ...idle, pointer: { ...point, down: true }, pressed: new Set([POINTER_DOWN]) });
    const chosen = stepBuilder(createBuilder(0), tap(traySpot(spec.parts.length, 1)), 1 / 30, 0);
    const placed = stepBuilder(chosen, tap(planToStage("floor", socketPoints(spec)[2]!)), 1 / 30, 0);
    expect(placed.build.placed).toEqual([null, null, spec.parts[1]!.id]);
  });
});
