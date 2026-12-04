import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/arcade/arcadeTypes";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import {
  CATCH_RADIUS,
  DIVE_SPEED,
  PONDS,
  createPond,
  kingfisherDive,
  missReason,
  seenFrom,
  toStage,
  type Fish,
  type KingfisherState,
} from "../../src/features/games3d/kingfisher-dive/rules";

const DT = kingfisherDive.timing.fixedTimeStepSeconds;

/** A fish's real position after `steps` more steps, with the game's own swimming rule. */
function fishAfter(fish: Fish, steps: number): { x: number; y: number } {
  let { x, vx } = fish;
  for (let i = 0; i < steps; i += 1) {
    x += vx * DT;
    if (x > fish.maxX) { x = 2 * fish.maxX - x; vx = -Math.abs(vx); }
    else if (x < fish.minX) { x = 2 * fish.minX - x; vx = Math.abs(vx); }
  }
  return { x, y: -fish.depth };
}

/** Aims where the first free fish will really be when the bird gets there (a few fixed-point passes). */
function leadAim(state: KingfisherState): { x: number; y: number } {
  const fish = state.fish.find((candidate) => !candidate.caught) as Fish;
  let aim = { x: fish.x, y: -fish.depth };
  for (let pass = 0; pass < 6; pass += 1) {
    const length = Math.hypot(aim.x - state.bird.x, aim.y - state.bird.y);
    // One step for the tap itself, then the steps of the dive.
    aim = fishAfter(fish, 1 + Math.ceil(length / (DIVE_SPEED * DT) - 1e-9));
  }
  return aim;
}

/** Taps the water once per perched moment at the chosen point. */
function tapPlan(choose: (state: KingfisherState) => { x: number; y: number }) {
  return (_time: number, state: KingfisherState) => {
    if (state.phase !== "perched") return {};
    const aim = choose(state);
    const pointer = toStage(aim.x, aim.y);
    return { pointer: { ...pointer, down: false }, press: [POINTER_DOWN, POINTER_UP] };
  };
}

describe("Kingfisher Dive", () => {
  it("is registered in the arcade catalog with a loader, matching levels and a host", async () => {
    const entry = ARCADE_GAMES.find((game) => game.id === kingfisherDive.id);
    expect(entry?.levelCount).toBe(kingfisherDive.levels.length);
    expect(entry?.worldId).toBe(kingfisherDive.worldId);
    expect(entry?.topics).toContain("refraction");
    expect(entry?.engine).toBe("3d");
    expect((await GAME_3D_LOADERS["kingfisher-dive"]!()).definition.levels).toBe(kingfisherDive.levels);
    expect(kingfisherDive.levels.length).toBeGreaterThanOrEqual(10);
  });

  it("draws every fish shallower than it really is, by more than the catch radius", () => {
    PONDS.forEach((pond) => {
      for (const fish of pond.fish) {
        const seen = seenFrom(pond, fish);
        expect(seen.apparentDepth).toBeLessThan(fish.depth);
        expect(fish.depth - seen.apparentDepth, `${pond.id} at x=${fish.x}`).toBeGreaterThan(CATCH_RADIUS);
      }
    });
  });

  it("every level can be won by aiming at where the fish really is (ahead of swimmers), with no misses", () => {
    PONDS.forEach((pond, level) => {
      const result = runArcadeLevel(kingfisherDive, level, tapPlan(leadAim), 120);
      expect(result.verdict.status, `${pond.id}: ${result.verdict.message}`).toBe("won");
      expect(result.state.divesUsed).toBe(pond.target);
      expect(result.stars).toBe(2);
    });
  });

  it("aiming at the fish you see always grabs too shallow, and running out of dives loses", () => {
    PONDS.forEach((pond, level) => {
      const result = runArcadeLevel(
        kingfisherDive,
        level,
        tapPlan((state) => {
          const fish = state.fish.find((candidate) => !candidate.caught) as Fish;
          const seen = seenFrom(pond, fish);
          return { x: seen.x, y: seen.y };
        }),
        120,
      );
      expect(result.verdict.status, pond.id).toBe("lost");
      expect(result.state.caught).toBe(0);
      expect(result.state.divesUsed).toBe(pond.dives);
    });
  });

  it("gives a bonus star for a good guess of where the first fish really is, and none for a poor one", () => {
    const answer = kingfisherDive.guess!.answer(createPond(0), 0);
    expect(runArcadeLevel(kingfisherDive, 0, tapPlan(leadAim), 60, answer).stars).toBe(3);
    const apparent = seenFrom(PONDS[0]!, PONDS[0]!.fish[0]!);
    const poorGuess = toStage(apparent.x, apparent.y);
    expect(runArcadeLevel(kingfisherDive, 0, tapPlan(leadAim), 60, poorGuess).stars).toBe(2);
  });

  it("explains a miss: too shallow when the grab is above a still fish", () => {
    const fish: Fish = { x: 4, depth: 1.6, vx: 0, minX: 4, maxX: 4, caught: false };
    expect(missReason({ x: 4, y: -1.1 }, [fish]).message).toMatch(/too shallow/i);
    expect(missReason({ x: 4, y: -2.2 }, [fish]).message).toMatch(/too deep/i);
    expect(missReason({ x: 4, y: -1.6 }, [{ ...fish, x: 5, minX: 3, maxX: 6, vx: 0.3 }]).message).toMatch(/ahead/i);
  });

  it("every level is won with the keyboard too: held arrows move the aim and Space dives", () => {
    PONDS.forEach((pond, level) => {
      const result = runArcadeLevel(
        kingfisherDive,
        level,
        (time, state) => {
          if (state.phase !== "perched") return {};
          const target = leadAim(state);
          const dx = target.x - state.aim.x;
          const dy = target.y - state.aim.y;
          // Both arrows at once when both are off, so the aim keeps up with a swimming fish.
          const held = [...(Math.abs(dx) > 0.02 ? [dx > 0 ? "aim-right" : "aim-left"] : []), ...(Math.abs(dy) > 0.02 ? [dy > 0 ? "aim-up" : "aim-down"] : [])];
          if (held.length) return { held };
          return time > 0 ? { press: ["dive"] } : {};
        },
        120,
      );
      expect(result.verdict.status, `${pond.id}: ${result.verdict.message}`).toBe("won");
    });
  });

  it("describes the scene and the physics in words", () => {
    const state = createPond(0);
    const input = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
    expect(kingfisherDive.describe(state, input, 0)).toMatch(/looks 0\.9 m deep/);
    const numbers = kingfisherDive.science.explain(state, 0);
    expect(numbers.find((item) => item.label === "Real depth")?.value).toBe("1.60 m");
    expect(kingfisherDive.science.assumptions.length).toBeGreaterThan(80);
  });
});
