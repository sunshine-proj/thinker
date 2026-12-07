import { describe, expect, it } from "vitest";
import { bestStarsByGame } from "../../src/game-engine/scoring/stars";

describe("stars", () => {
  it("keeps the best stars recorded for each game", () => {
    expect(bestStarsByGame([
      { gameId: "a", stars: 4, completionStatus: "completed" },
      { gameId: "a", stars: 7, completionStatus: "completed" },
      { gameId: "b", completionStatus: "completed" },
      { gameId: "c", stars: 2, completionStatus: "abandoned" },
    ])).toEqual({ a: 7 });
  });
});
