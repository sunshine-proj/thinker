import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/play3d/arcadeTypes";
import { APPLIANCES, LEVEL_COUNT, PARTIES, STATIONS, WORKING_MAX, dynamoDisco, judgePlant, loadOf, voltageOf, type DiscoState } from "../../src/features/games3d/dynamo-disco/rules";
import { MATCHES, NO_CHARGE_RADIUS, createMatch, cycleCharge, sparkSoccer, type PlacedCharge } from "../../src/features/games3d/spark-soccer/rules";
import { MAX_FIELD, STORMS, auroraGuardians, stormParticles } from "../../src/features/games3d/aurora-guardians/rules";
import { calculateDynamoDecayRate } from "../../src/physics/electromagnetism";
import { DYNAMO } from "../../src/features/games3d/dynamo-disco/rules";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");

describe("Dynamo Disco", () => {
  const driver = (level: number, target = 12) => (_t: number, state: Parameters<typeof voltageOf>[0] & { on: readonly boolean[] }) => {
    const needs = PARTIES[level]!.needs;
    const missing = needs.filter((index) => !state.on[index]);
    if (missing.length > 0) return { press: missing.map((index) => APPLIANCES[index]!.id) };
    return voltageOf(state) < target - 0.6 ? { press: ["pedal"] } : {};
  };

  it("every party is won without a flicker by pedalling to keep the voltage in the band", () => {
    PARTIES.forEach((party, level) => {
      const result = runArcadeLevel(dynamoDisco, level, driver(level), party.timeLimit);
      won(result, party.id);
      expect(result.stars).toBe(3);
    });
  });

  it("more appliances need more pedalling: the full party takes more strokes per second than the lights alone", () => {
    const lights = runArcadeLevel(dynamoDisco, 0, driver(0), 60);
    const everything = runArcadeLevel(dynamoDisco, 4, driver(4), 60);
    expect(everything.state.strokes / everything.time).toBeGreaterThan(1.5 * (lights.state.strokes / lights.time));
    expect(calculateDynamoDecayRate(DYNAMO, loadOf([true, true, true, true]))).toBeGreaterThan(3 * calculateDynamoDecayRate(DYNAMO, loadOf([true, false, false, false])));
  });

  it("pedalling flat out with only the lights on makes them flicker, and the party never starts", () => {
    const result = runArcadeLevel(dynamoDisco, 0, (_t, state) => (state.on[0] ? { press: ["pedal"] } : { press: ["lights"] }), 40);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.overloads).toBeGreaterThan(0);
    expect(voltageOf(result.state)).toBeGreaterThan(WORKING_MAX);
  });

  /** With the keys: pick the coil, turn the dial to the wanted value, run the turbine. */
  const engineer = (coil: number, value: number) => (_t: number, s: DiscoState) => {
    const plant = s.plant!;
    if (plant.run !== null) return {};
    if (plant.coil !== coil) return { press: ["coil"] };
    if (Math.abs(plant.dial - value) > 1e-6) return { press: [plant.dial < value ? "faster" : "slower"] };
    return { press: ["run"] };
  };
  const WINNING: readonly (readonly [number, number])[] = [[0, 100], [1, 235], [2, 0.19]];

  it("runs all three power stations with the keys", () => {
    expect(LEVEL_COUNT).toBe(PARTIES.length + STATIONS.length);
    WINNING.forEach(([coil, value], i) => {
      const result = runArcadeLevel(dynamoDisco, PARTIES.length + i, engineer(coil, value), 30);
      won(result, STATIONS[i]!.id);
      expect(result.stars).toBe(3);
    });
  });

  it("wastes too much in a long coil, and loses a station after three poor runs", () => {
    expect(judgePlant(STATIONS[1]!, { coil: 3, dial: 120 }).message).toMatch(/waste/);
    let runs = 0;
    const result = runArcadeLevel(dynamoDisco, PARTIES.length, (_t, s) => (s.plant!.run === null ? { press: ["run"] } : s.plant!.run >= 2 ? (runs++ % 2 === 0 ? { press: ["faster"] } : {}) : {}), 60);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.plant!.tries).toBe(3);
  });

  it("not pedalling at all fizzles out", () => {
    expect(runArcadeLevel(dynamoDisco, 0, () => ({ press: ["lights"] }), 41).verdict.status).toBe("lost");
  });
});

describe("Spark Soccer", () => {
  /** Winning set-ups found by a brute-force search over placements. */
  const SOLUTIONS: Record<string, readonly PlacedCharge[]> = {
    "pull-it-in": [{ x: 4, y: 4, sign: 1 }],
    "push-it-back": [{ x: 4, y: 9, sign: 1 }],
    "bend-it": [{ x: 4, y: 4, sign: 1 }, { x: 10, y: 1, sign: -1 }],
    "keeper-charge": [{ x: 2, y: 1, sign: 1 }, { x: 22, y: 6, sign: -1 }],
    "corner-kick": [{ x: 1, y: 5, sign: 1 }],
    "the-wall": [{ x: 4, y: 9, sign: -1 }, { x: 16, y: 11, sign: 1 }],
    "double-trouble": [{ x: 4, y: 3, sign: -1 }],
    "cup-final": [{ x: 2, y: 8, sign: 1 }, { x: 12, y: 7, sign: -1 }],
    "from-below": [{ x: 1, y: 5, sign: -1 }, { x: 14, y: 10, sign: -1 }],
    "pull-past-the-keeper": [{ x: 1, y: 6, sign: 1 }, { x: 1, y: 9, sign: -1 }],
  };

  /** Taps the pitch once for a plus charge, twice for a minus one, then kicks. */
  function tapPlan(placed: readonly PlacedCharge[]) {
    const taps = placed.flatMap((charge) => Array.from({ length: charge.sign > 0 ? 1 : 2 }, () => ({ x: charge.x * 40, y: charge.y * 40 })));
    let step = 0;
    return () => {
      const tap = taps[step];
      step += 1;
      if (tap) return { pointer: { ...tap, down: false }, press: [POINTER_DOWN] };
      return step === taps.length + 1 ? { press: ["kick"] } : {};
    };
  }

  it("every match is scored with the first kick by placing charges with taps", () => {
    MATCHES.forEach((match, level) => {
      const solution = SOLUTIONS[match.id];
      expect(solution, match.id).toBeDefined();
      expect(solution!.length).toBeLessThanOrEqual(match.charges);
      const result = runArcadeLevel(sparkSoccer, level, tapPlan(solution!), 30);
      won(result, match.id);
      expect(result.stars).toBe(3);
      expect(result.state.placed).toEqual(solution);
    });
  });

  /** Moves the keyboard box with the arrows and presses Space once for plus, twice for minus, then Enter kicks. */
  function keyPlan(placed: readonly PlacedCharge[]) {
    const presses = placed.flatMap((charge) => Array.from({ length: charge.sign > 0 ? 1 : 2 }, () => charge));
    let done = 0;
    return (_t: number, state: { cursor: { x: number; y: number } }) => {
      const goal = presses[done];
      if (!goal) return done++ === presses.length ? { press: ["kick"] } : {};
      if (state.cursor.x !== goal.x) return { press: [state.cursor.x < goal.x ? "right" : "left"] };
      if (state.cursor.y !== goal.y) return { press: [state.cursor.y < goal.y ? "down" : "up"] };
      done += 1;
      return { press: ["place"] };
    };
  }

  it("every match is also scored with the keyboard alone", () => {
    MATCHES.forEach((match, level) => {
      const result = runArcadeLevel(sparkSoccer, level, keyPlan(SOLUTIONS[match.id]!), 60);
      won(result, match.id);
      expect(result.state.placed).toEqual(SOLUTIONS[match.id]);
    });
  });

  it("kicking with no charges never scores", () => {
    MATCHES.forEach((match, level) => {
      const result = runArcadeLevel(sparkSoccer, level, (_t, state) => (state.phase === "setup" ? { press: ["kick"] } : {}), 60);
      expect(result.verdict.status, match.id).toBe("lost");
    });
  });

  it("cycles a spot plus → minus → empty, keeps to the charge allowance and away from the kick spot", () => {
    const match = MATCHES[0]!;
    let placed = cycleCharge(match, [], 10, 3);
    expect(placed).toEqual([{ x: 10, y: 3, sign: 1 }]);
    placed = cycleCharge(match, placed, 10, 3);
    expect(placed).toEqual([{ x: 10, y: 3, sign: -1 }]);
    expect(cycleCharge(match, placed, 12, 3)).toBe(placed);
    expect(cycleCharge(match, placed, 10, 3)).toEqual([]);
    expect(cycleCharge(match, [], match.start.x + 1, match.start.y)).toEqual([]);
    expect(NO_CHARGE_RADIUS).toBeGreaterThanOrEqual(3);
    expect(createMatch(0).placed).toEqual([]);
  });
});

describe("Aurora Guardians", () => {
  const pointerFor = (angle: number) => ({ x: (12 + 5 * Math.cos(angle)) * 40, y: 540 - (6.75 + 5 * Math.sin(angle)) * 40, down: true });
  const play = (level: number, angle: number, strength: number) =>
    runArcadeLevel(auroraGuardians, level, (_t, state) => ({ pointer: pointerFor(angle), held: state.strength < strength ? ["stronger"] : [] }), 60);
  const aim = (level: number) => {
    const storm = STORMS[level]!;
    return Math.atan2(-13.3, (storm.aurora.from + storm.aurora.to) / 2 - (storm.entry.from + storm.entry.to) / 2);
  };

  it("every storm is won by turning the field lines towards the polar sky with a moderate field", () => {
    STORMS.forEach((storm, level) => {
      const result = play(level, aim(level), 3);
      won(result, storm.id);
      expect(result.state.hits).toBe(0);
      expect(result.stars).toBe(3);
    });
  });

  it("every storm is also won with the keyboard alone: turn the lines with ← →, strengthen with ↑", () => {
    STORMS.forEach((storm, level) => {
      const target = aim(level);
      const result = runArcadeLevel(
        auroraGuardians,
        level,
        (_t, state) => {
          const held: string[] = [];
          if (Math.abs(state.angle - target) > 0.004) held.push(state.angle < target ? "turn-left" : "turn-right");
          if (state.strength < 3) held.push("stronger");
          return { held };
        },
        60,
      );
      won(result, storm.id);
      expect(result.state.hits).toBe(0);
    });
  });

  it("with no field, every storm rains on the cities", () => {
    STORMS.forEach((storm, level) => {
      const result = runArcadeLevel(auroraGuardians, level, () => ({}), 60);
      expect(result.verdict.status, storm.id).toBe("lost");
      expect(result.state.hits).toBeGreaterThan(0);
    });
  });

  it("field lines pointing the wrong way miss the polar sky, and too strong a field drains the power", () => {
    expect(play(0, -Math.PI / 2, 4).verdict.status).toBe("lost");
    const lowPower = STORMS.findIndex((storm) => storm.id === "low-power");
    const flatOut = play(lowPower, aim(lowPower), MAX_FIELD);
    expect(flatOut.state.powerUsed).toBeCloseTo(STORMS[lowPower]!.power, 9);
    expect(flatOut.verdict.status).toBe("lost");
  });

  it("protons and electrons spin in opposite directions round the same field", () => {
    const particles = stormParticles(STORMS.findIndex((storm) => storm.id === "electrons-too"));
    expect(particles.some((p) => p.chargeToMass > 0)).toBe(true);
    expect(particles.some((p) => p.chargeToMass < 0)).toBe(true);
    // Same storm, same particles every time.
    expect(stormParticles(3)).toEqual(stormParticles(3));
  });
});
