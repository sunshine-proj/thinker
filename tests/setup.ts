import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { useProgressStore } from "../src/store/progressStore";

afterEach(async () => {
  cleanup();
  // Pages flush resumable state on unmount; keep tests independent.
  await new Promise((resolve) => setTimeout(resolve, 0));
  await useProgressStore.getState().clearProgress();
});

/**
 * Game audit (ROADMAP task 215, `npm run verify:games`): with ARCADE_AUDIT set to a file path, every
 * headless arcade run records the game, level, outcome and whether its plan used the pointer, so a script
 * can check that every level is won with the keyboard alone and every game can be lost.
 */
vi.mock("../src/game-engine/arcade/arcadeModel", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/game-engine/arcade/arcadeModel")>();
  const file = process.env.ARCADE_AUDIT;
  if (!file) return original;
  const { appendFileSync } = await import("node:fs");
  const { isLiveArcadeGame } = await import("../src/data/games/arcadeCatalog");
  const runArcadeLevel: typeof original.runArcadeLevel = (definition, level, plan, maximumSimulatedSeconds, guess) => {
    let pointer = false;
    const result = original.runArcadeLevel(
      definition,
      level,
      (time, state) => {
        const step = plan(time, state);
        // A released pointer is not an action; a press, a drag or a tap is.
        if (step.pointer?.down || step.press?.includes("pointer-down")) pointer = true;
        return step;
      },
      maximumSimulatedSeconds,
      guess,
    );
    appendFileSync(file, `${JSON.stringify({ game: definition.id, adapted: isLiveArcadeGame(definition.id), levels: definition.levels.length, level, status: result.verdict.status, pointer })}\n`);
    return result;
  };
  return { ...original, runArcadeLevel };
});

/** The same audit for the 3D games, played headlessly with `runGame3DLevel`. */
vi.mock("../src/game-engine/play3d/model", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/game-engine/play3d/model")>();
  const file = process.env.ARCADE_AUDIT;
  if (!file) return original;
  const { appendFileSync } = await import("node:fs");
  const runGame3DLevel: typeof original.runGame3DLevel = (definition, level, plan, maximumSimulatedSeconds, guess) => {
    let pointer = false;
    const result = original.runGame3DLevel(
      definition,
      level,
      (time, state) => {
        const step = plan(time, state);
        if (step.pointer?.down || step.press?.includes("pointer-down")) pointer = true;
        return step;
      },
      maximumSimulatedSeconds,
      guess,
    );
    appendFileSync(file, `${JSON.stringify({ game: definition.id, adapted: false, levels: definition.levels.length, level, status: result.verdict.status, pointer })}\n`);
    return result;
  };
  return { ...original, runGame3DLevel };
});
