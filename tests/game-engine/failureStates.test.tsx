import { describe, expect, it } from "vitest";
import { createGameLifecycle, transitionGameLifecycle } from "../../src/game-engine/core/GameLifecycle";
import { REACTOR_ROUNDS, runReactor } from "../../src/features/games/reactor-operator/reactorOperator";

describe("FAILED lifecycle state", () => {
  it("goes playing → failed → playing on retry, and resets from failed", () => {
    const playing = transitionGameLifecycle(createGameLifecycle(), "start");
    const failed = transitionGameLifecycle(playing, "fail");
    expect(failed.status).toBe("failed");
    expect(transitionGameLifecycle(failed, "retry").status).toBe("playing");
    expect(transitionGameLifecycle(failed, "reset").status).toBe("ready");
    expect(() => transitionGameLifecycle(failed, "pause")).toThrow();
    expect(() => transitionGameLifecycle(createGameLifecycle(), "fail")).toThrow();
  });
});

describe("physically catastrophic outcomes", () => {
  it("flag prompt criticality", () => {
    expect(runReactor(REACTOR_ROUNDS[2]!, { k: 1.008 }).catastrophe?.title).toMatch(/prompt critical/);
    expect(runReactor(REACTOR_ROUNDS[2]!, { k: 1.0025 }).catastrophe).toBeUndefined();
  });
});
