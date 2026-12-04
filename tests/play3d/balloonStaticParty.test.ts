import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/arcade/arcadeTypes";
import { PARTIES, SPOTS, balloonGap, balloonStaticParty, createParty, stepParty, type BalloonState } from "../../src/features/games3d/balloon-static-party/rules";

/** Charges for both balloons that meet the goal within the rub limit (A can only gain hair charge). */
function target(level: number): [number, number] | null {
  const party = PARTIES[level]!;
  for (let a = party.startA; a >= party.startA - party.rubLimit; a -= 1) {
    for (let b = -party.rubLimit; b <= party.rubLimit; b += 1) {
      const rubs = party.startA - a + Math.abs(b - party.startB);
      const gap = balloonGap(a, b);
      const fits = party.gap[1] === 0 ? gap === 0 && a * b < 0 : gap >= party.gap[0] + 0.002 && gap <= party.gap[1] - 0.002;
      if (rubs > 0 && rubs <= party.rubLimit && fits) return [a, b];
    }
  }
  return null;
}
const rubTo = (a: number, b: number) => (_t: number, s: BalloonState) => ({ press: s.a > a ? ["hairA"] : s.b > b ? ["hairB"] : s.b < b ? ["bagB"] : [] });

describe("Balloon Static Party (3D)", () => {
  it("every party can be won with the keyboard", () => {
    expect(PARTIES.length).toBeGreaterThanOrEqual(10);
    PARTIES.forEach((party, level) => {
      const wanted = target(level);
      expect(wanted, party.title).not.toBeNull();
      const result = runArcadeLevel(balloonStaticParty, level, rubTo(...wanted!), 15);
      expect(result.verdict.status, `${party.title}: ${result.verdict.message}`).toBe("won");
    });
  });

  it("rubbing past the limit loses, and grounding returns the starting charges", () => {
    const tired = runArcadeLevel(balloonStaticParty, 0, () => ({ press: ["hairA"] }), 10);
    expect(tired.verdict.status).toBe("lost");
    const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
    let state = stepParty(createParty(2), { ...idle, pressed: new Set(["hairA"]) }, 1 / 60, 2);
    expect(state.a).toBe(-1);
    state = stepParty(state, { ...idle, pressed: new Set(["ground"]) }, 1 / 60, 2);
    expect([state.a, state.b]).toEqual([PARTIES[2]!.startA, PARTIES[2]!.startB]);
  });

  it("tapping the hair or the bag rubs a balloon", () => {
    const bag = SPOTS.find((spot) => spot.action === "bagB")!;
    const state = stepParty(createParty(0), { pointer: { x: bag.x, y: bag.y, down: true }, held: new Set(), pressed: new Set([POINTER_DOWN]), guess: null }, 1 / 60, 0);
    expect(state.b).toBe(1);
  });
});
