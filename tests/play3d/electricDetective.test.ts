import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/arcade/arcadeTypes";
import {
  CASES, MINIMUM_PROBE_DISTANCE_CM, caseOf, createCase, electricDetective, evaluateDetective, fewestProbes, measureForce, probeRefusal, readingFor, stepCase, toStage,
  type DetectiveCase, type DetectiveState, type Point,
} from "../../src/features/games3d/electric-detective/rules";
import { COULOMB_CONSTANT } from "../../src/physics/core";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };

/** Works a case out from force readings alone, as a physicist would: never from the hidden values directly. */
function solve(round: DetectiveCase, probes: readonly Point[]) {
  const readings = probes.map((probe) => readingFor(round, probe));
  const [a, b] = readings as [ReturnType<typeof readingFor>, ReturnType<typeof readingFor>];
  const unit = (r: typeof a) => r.forceMicronewtons.scale(1 / r.magnitudeMicronewtons);
  const chargeAt = (source: Point) => (a.magnitudeMicronewtons * 1e-6 * (Math.hypot(probes[0]!.xCm - source.xCm, probes[0]!.yCm - source.yCm) / 100) ** 2) / (COULOMB_CONSTANT * 1e-9) / 1e-9;
  const pushes = (source: Point) => unit(a).x * (probes[0]!.xCm - source.xCm) + unit(a).y * (probes[0]!.yCm - source.yCm) > 0;
  let source: Point;
  if (round.knownPosition) source = round.hidden;
  else if (round.knownCharge) {
    const r = Math.sqrt((COULOMB_CONSTANT * Math.abs(round.hidden.chargeNanocoulombs) * 1e-18) / (a.magnitudeMicronewtons * 1e-6)) * 100;
    const sign = Math.sign(round.hidden.chargeNanocoulombs);
    source = { xCm: probes[0]!.xCm - sign * unit(a).x * r, yCm: probes[0]!.yCm - sign * unit(a).y * r };
  } else {
    const ua = unit(a);
    const ub = unit(b);
    const det = ua.x * -ub.y + ub.x * ua.y;
    const dx = probes[1]!.xCm - probes[0]!.xCm;
    const dy = probes[1]!.yCm - probes[0]!.yCm;
    const t = (dx * -ub.y + ub.x * dy) / det;
    source = { xCm: probes[0]!.xCm + ua.x * t, yCm: probes[0]!.yCm + ua.y * t };
  }
  const charge = round.knownCharge ? round.hidden.chargeNanocoulombs : (pushes(source) ? 1 : -1) * chargeAt(source);
  return { xCm: Math.round(source.xCm), yCm: Math.round(source.yCm), chargeNanocoulombs: Math.round(charge) };
}

const PROBES: readonly Point[] = [{ xCm: 50, yCm: 5 }, { xCm: 5, yCm: 55 }];

/** With the keys: walk the cursor to each probe point and read, put the ? where the readings point, set the charge, answer. */
function keys(level: number) {
  const round = caseOf(level);
  const probes = PROBES.slice(0, fewestProbes(round));
  const answer = solve(round, probes);
  const walk = (s: DetectiveState, to: Point) => (s.cursor.xCm !== to.xCm ? (s.cursor.xCm < to.xCm ? "right" : "left") : s.cursor.yCm !== to.yCm ? (s.cursor.yCm < to.yCm ? "up" : "down") : null);
  return (_t: number, s: DetectiveState) => {
    const next = probes[s.probes.length];
    if (next) return { press: [walk(s, next) ?? "probe"] };
    if (!round.knownPosition && (s.guess.xCm !== answer.xCm || s.guess.yCm !== answer.yCm)) return { press: [walk(s, answer) ?? "mark"] };
    if (s.guess.chargeNanocoulombs !== answer.chargeNanocoulombs) return { press: [s.guess.chargeNanocoulombs < answer.chargeNanocoulombs ? "more" : "less"] };
    return { press: ["accuse"] };
  };
}

describe("force readings", () => {
  it("equal k q Q / r², away from a positive charge, and fall with the square of distance", () => {
    const reading = readingFor(caseOf(0), { xCm: 35, yCm: 20 });
    expect(reading.magnitudeMicronewtons).toBeCloseTo(((COULOMB_CONSTANT * 4e-18) / 0.25) * 1e6, 6);
    expect(reading.directionDegrees).toBeCloseTo(-90, 6);
    const source = { xCm: 50, yCm: 50, chargeNanocoulombs: 2 };
    expect(measureForce(source, { xCm: 60, yCm: 50 }).magnitudeMicronewtons / measureForce(source, { xCm: 70, yCm: 50 }).magnitudeMicronewtons).toBeCloseTo(4, 8);
  });
});

describe("Electric Detective", () => {
  it.each(CASES.map((round, level) => [level + 1, round.title, level] as const))("case %i (%s) is solved from its readings with the keys", (_n, _title, level) => {
    const result = runArcadeLevel(electricDetective, level, keys(level), 60);
    expect(result.verdict.status, result.verdict.message).toBe("won");
    expect(result.stars).toBe(3);
  });

  it("is lost on a wrong answer, with the mismatch against a reading explained", () => {
    const hasty = runArcadeLevel(electricDetective, 0, (_t, s) => ({ press: [s.probes.length === 0 ? "probe" : "accuse"] }), 5);
    expect(hasty.verdict.status).toBe("lost");
    const outcome = evaluateDetective(caseOf(0), { probes: [{ xCm: 80, yCm: 20 }], guess: { xCm: 10, yCm: 10, chargeNanocoulombs: 4 } });
    expect(outcome.success).toBe(false);
    expect(outcome.feedback).toMatch(/does not match reading 1/);
  });

  it("refuses readings next to the charge, twice in one place, or beyond the allowance", () => {
    const round = caseOf(0);
    expect(probeRefusal(round, [], { xCm: 36, yCm: 71 })).toMatch(new RegExp(`within ${MINIMUM_PROBE_DISTANCE_CM} cm`));
    expect(probeRefusal(round, [{ xCm: 1, yCm: 1 }], { xCm: 1, yCm: 1 })).toMatch(/already/);
    expect(probeRefusal(round, [{ xCm: 1, yCm: 1 }, { xCm: 2, yCm: 1 }, { xCm: 3, yCm: 1 }], { xCm: 9, yCm: 9 })).toMatch(/all 3/);
  });

  it("takes a reading where the arena is tapped and lets the ? be dragged", () => {
    const tap = { ...idle, pointer: { ...toStage({ xCm: 80, yCm: 20 }), down: true }, pressed: new Set([POINTER_DOWN]) };
    expect(stepCase(createCase(0), tap, 1 / 30, 0).probes).toEqual([{ xCm: 80, yCm: 20 }]);
    const grab = { ...idle, pointer: { ...toStage({ xCm: 50, yCm: 50 }), down: true }, pressed: new Set([POINTER_DOWN]) };
    const held = stepCase(createCase(0), grab, 1 / 30, 0);
    const moved = stepCase(held, { ...idle, pointer: { ...toStage({ xCm: 20, yCm: 30 }), down: true } }, 1 / 30, 0);
    expect(moved.guess).toMatchObject({ xCm: 20, yCm: 30 });
    expect(moved.probes).toEqual([]);
  });
});
