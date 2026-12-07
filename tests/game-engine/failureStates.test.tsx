import { describe, expect, it } from "vitest";
import { createGameLifecycle, transitionGameLifecycle } from "../../src/game-engine/core/GameLifecycle";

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
