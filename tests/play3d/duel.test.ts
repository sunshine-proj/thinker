import { describe, expect, it } from "vitest";
import { NEW_SEARCH, SKILLS, advanceSearch, aimWithError, considered, searchDone, seeded, seededNormal } from "../../src/game-engine/play3d/duel/opponent";
import { parseSavedMatch } from "../../src/game-engine/play3d/duel/MatchScreens";
import { addResult, readTally } from "../../src/game-engine/play3d/duel/record";
import { isComputer, otherSide, sideName, turnText } from "../../src/game-engine/play3d/duel/turns";
import type { MatchSetup } from "../../src/game-engine/play3d/types";

const computer: MatchSetup = { opponent: "computer", skill: "easy", arena: 0 };
const two: MatchSetup = { ...computer, opponent: "player" };

describe("duel turns", () => {
  it("names each side and says whose turn it is", () => {
    expect([sideName(computer, 0), sideName(computer, 1)]).toEqual(["You", "Computer"]);
    expect([sideName(two, 0), sideName(two, 1)]).toEqual(["Player 1", "Player 2"]);
    expect(turnText(computer, 0)).toBe("Your turn");
    expect(turnText(two, 1)).toBe("Player 2's turn");
    expect(isComputer(computer, 1)).toBe(true);
    expect(isComputer(two, 1)).toBe(false);
    expect(isComputer(null, 1)).toBe(true);
    expect(otherSide(0)).toBe(1);
  });

  it("saves and checks unfinished matches, and keeps a tally against the computer", () => {
    const saved = { version: 1, match: computer, state: { any: true } };
    expect(parseSavedMatch(saved, 2)).toEqual(saved);
    for (const bad of [null, {}, { ...saved, version: 2 }, { ...saved, match: { ...computer, arena: 5 } }, { ...saved, match: { ...computer, skill: "wizard" } }]) expect(parseSavedMatch(bad, 2)).toBeNull();
    localStorage.clear();
    addResult("snooker", "easy", true);
    addResult("snooker", "easy", false);
    expect(readTally("snooker", "easy")).toEqual({ wins: 1, losses: 1 });
    expect(readTally("snooker", "hard")).toEqual({ wins: 0, losses: 0 });
    localStorage.setItem("physics-playground.matches.snooker", "oops");
    expect(readTally("snooker", "easy")).toEqual({ wins: 0, losses: 0 });
    localStorage.clear();
  });
});

describe("computer opponent", () => {
  it("is repeatable, looks at fewer shots and aims worse when easier", () => {
    expect(seeded(5)).toBe(seeded(5));
    const samples = Array.from({ length: 4000 }, (_, i) => seededNormal(i));
    expect(samples.reduce((a, b) => a + b, 0) / samples.length).toBeCloseTo(0, 1);
    expect(samples.reduce((a, b) => a + b * b, 0) / samples.length).toBeCloseTo(1, 1);
    expect(considered(100, "hard")).toHaveLength(100);
    expect(considered(100, "easy")).toHaveLength(35);
    expect(SKILLS.easy.aimError).toBeGreaterThan(SKILLS.medium.aimError);
    expect(SKILLS.medium.aimError).toBeGreaterThan(SKILLS.hard.aimError);
    expect(Math.abs(aimWithError(1, 10, "hard", 3).angle - 1)).toBeLessThan(0.01);
  });

  it("searches a few candidates at a time and keeps the best", () => {
    const indices = [0, 1, 2, 3, 4];
    let search = advanceSearch(NEW_SEARCH, indices, (i) => -Math.abs(i - 3), 2);
    expect(searchDone(search, indices)).toBe(false);
    search = advanceSearch(search, indices, (i) => -Math.abs(i - 3), 10);
    expect(searchDone(search, indices)).toBe(true);
    expect(search.best).toBe(3);
  });
});
