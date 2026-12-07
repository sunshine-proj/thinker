import { describe, expect, it } from "vitest";
import { LAB_CASES } from "../../src/features/games3d/potion-racers/lab";
import { RACES, RACE_TRIES, judgeRace, potionRacers, raceOf, type PotionState } from "../../src/features/games3d/potion-racers/rules";
import { PRESSURE_CASES } from "../../src/features/games3d/splash-fountain-park/pressure";
import { PARKS, PIPE_ORDER, TANK_MAX, TANK_MIN, TANK_STEP, judgePark, splashFountainPark, type ParkState, type PipeChoice } from "../../src/features/games3d/splash-fountain-park/rules";
import { KITE_DAYS, LINE_STRENGTH, TILT_MAX, TILT_MIN, TILT_PER_PIXEL, kiteFestival, settleElevation, windAt, type KiteGameState } from "../../src/features/games3d/kite-festival/rules";
import { FLOAT_CASES } from "../../src/features/games3d/pirate-cargo-ship/floating";
import { BARGE, SHIP, hullCondition, type Load } from "../../src/features/games3d/pirate-cargo-ship/hulls";
import { CRATES, DECK, VOYAGES, pirateCargoShip, reachOf, type PirateState, type Voyage } from "../../src/features/games3d/pirate-cargo-ship/rules";
import { DIVES, NEUTRAL_BALLAST, submarineExplorer, type SubState } from "../../src/features/games3d/submarine-explorer/rules";
import { CONTESTS, THROWS, glide, paperPlaneContest, type PlaneState } from "../../src/features/games3d/paper-plane-contest/rules";
import { FLIGHTS, flightSimulator, type FlyState } from "../../src/features/games3d/flight-simulator/rules";
import { PIPE_LEVELS, TRIES, pipePuzzle, runPipes, type PipeState } from "../../src/features/games3d/pipe-puzzle/rules";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, type ArcadeRules } from "../../src/game-engine/arcade/arcadeTypes";
import { CASE_TRIES, type CaseState, type TuneCase } from "../../src/game-engine/play3d/tuneCase";
import { DIAMOND_KITE, LIGHT_PLANE, calculateKiteEquilibriumTension, calculateLiftSlope, calculateRequiredLiftCoefficient } from "../../src/physics/fluids";

type Result = { verdict: { status: string; message: string } };
const won = (result: Result, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const lost = (result: Result, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("lost");

/**
 * A keyboard player: every other step presses the keys `choose` names, as the 3D shell delivers them (held actions as
 * held, the rest as presses), and lets go in between.
 */
function keys<State>(rules: ArcadeRules<State>, choose: (state: State) => readonly (string | null)[]) {
  const holds = new Set(rules.actions.filter((action) => action.hold).map((action) => action.id));
  let rest = false;
  return (_time: number, state: State): ArcadePlanStep => {
    rest = !rest;
    if (!rest) return {};
    const ids = choose(state).filter((id): id is string => id !== null);
    return { held: ids.filter((id) => holds.has(id)), press: ids.filter((id) => !holds.has(id)) };
  };
}

/** Plays a "set it, then test it" level: bring the value to `target` by the fine and coarse keys, then press `test`. */
function playCase<State extends { lab: CaseState | null }>(rules: ArcadeRules<State>, level: number, entry: TuneCase, target: number, test: string) {
  const knob = entry.knobs.value;
  return runArcadeLevel(
    rules,
    level,
    keys(rules, (state: State) => {
      const gap = target - state.lab!.tune.values.value;
      if (Math.abs(gap) < knob.step / 2) return [test];
      const pair = [...knob.keys].sort((a, b) => b[2] - a[2]).find(([, , change]) => change <= Math.abs(gap) + knob.step / 2)!;
      return [pair[gap > 0 ? 1 : 0]];
    }),
    120,
  );
}

function everyCase<State extends { lab: CaseState | null }>(rules: ArcadeRules<State>, first: number, cases: readonly TuneCase[], test: string) {
  cases.forEach((entry, index) => {
    expect(entry.judge(entry.answer).ok, entry.id).toBe(true);
    expect(entry.judge(entry.start.value).ok, entry.id).toBe(false);
    const result = playCase(rules, first + index, entry, entry.answer, test);
    won(result, entry.id);
    expect(result.stars, entry.id).toBe(3);
    const missed = runArcadeLevel(rules, first + index, keys(rules, () => [test]), 60);
    lost(missed, entry.id);
    expect(missed.state.lab!.shots).toBe(CASE_TRIES);
  });
}

describe("Splash Fountain Park", () => {
  const solve = (level: number) => {
    const park = PARKS[level]!;
    for (let tank = TANK_MIN; tank <= TANK_MAX + 1e-9; tank += TANK_STEP) {
      for (let code = 0; code < 3 ** park.nozzles.length; code += 1) {
        const pipes = park.nozzles.map((_, i) => PIPE_ORDER[Math.floor(code / 3 ** i) % 3]!);
        if (judgePark(level, tank, pipes).ok) return { tank, pipes };
      }
    }
    throw new Error(`no solution for ${park.id}`);
  };
  const builder = (target: { tank: number; pipes: readonly PipeChoice[] }) =>
    keys(splashFountainPark, (state: ParkState) => {
      if (state.phase !== "editing") return [];
      if (state.tank < target.tank - 1e-9) return ["raise"];
      if (state.tank > target.tank + 1e-9) return ["lower"];
      if (state.pipes[state.selected] !== target.pipes[state.selected]) return ["cycle"];
      if (state.pipes.some((pipe, i) => pipe !== target.pipes[i])) return ["next"];
      return ["open"];
    });

  it("keeps the ten parks first and wins every one by keyboard", () => {
    expect(splashFountainPark.levels.slice(0, 10).map((level) => level.id)).toEqual(PARKS.map((park) => park.id));
    PARKS.forEach((park, level) => won(runArcadeLevel(splashFountainPark, level, builder(solve(level)), 90), park.id));
    lost(runArcadeLevel(splashFountainPark, 0, keys(splashFountainPark, (s: ParkState) => (s.phase === "editing" ? ["open"] : [])), 90), "no change");
  });

  it("wins and loses the three pressure levels taken from Water Pressure", () => everyCase(splashFountainPark, PARKS.length, PRESSURE_CASES, "open"));
});

describe("Kite Festival", () => {
  const DEG = Math.PI / 180;
  const memo = new Map<string, { e: number | null; t: number | null }>();
  const settle = (tilt: number, wind: number) => {
    const key = `${tilt}/${wind.toFixed(1)}`;
    let value = memo.get(key);
    if (!value) {
      const w = Number(wind.toFixed(1));
      value = { e: settleElevation(tilt, w), t: calculateKiteEquilibriumTension(DIAMOND_KITE, tilt * DEG, w) };
      memo.set(key, value);
    }
    return value;
  };
  /** A careful pilot: aims a little past the next ribbon, keeps out of the stall and eases off in gusts. */
  const pilot = (level: number) => (_t: number, state: KiteGameState): ArcadePlanStep => {
    const day = KITE_DAYS[level]!;
    const ribbon = day.ribbons[state.ribbon];
    if (ribbon === undefined) return {};
    const target = ribbon + (ribbon > state.kite.elevation / DEG ? 4 : -4);
    const winds = [windAt(day, state.time), windAt(day, state.time + 1.5), windAt(day, state.time + 3)];
    const low = Math.min(...winds);
    const high = Math.max(...winds);
    let best = state.tilt;
    let bestError = Infinity;
    for (let tilt = TILT_MIN; tilt <= TILT_MAX; tilt += 1) {
      const calm = settle(tilt, low).e;
      const gusty = settle(tilt, high);
      if (calm === null || gusty.e === null || calm < 10 * DEG || (gusty.t ?? Infinity) > LINE_STRENGTH * 0.7) continue;
      const error = Math.abs(calm / DEG - target) + 0.3 * Math.abs(gusty.e / DEG - target);
      if (error < bestError) {
        bestError = error;
        best = tilt;
      }
    }
    const alpha = state.alpha / DEG;
    if (state.stalled || alpha > 20 || state.tension > LINE_STRENGTH * 0.75) return { press: ["less-angle"] };
    if (best > state.tilt && alpha < 18 && state.tension < LINE_STRENGTH * 0.55) return { press: ["more-angle"] };
    return best < state.tilt ? { press: ["less-angle"] } : {};
  };

  it("has ten days, all winnable by keyboard", () => {
    expect(KITE_DAYS).toHaveLength(10);
    KITE_DAYS.forEach((day, level) => {
      const result = runArcadeLevel(kiteFestival, level, pilot(level), day.seconds + 1);
      won(result, day.id);
      expect(result.state.stalls, day.id).toBe(0);
    });
  });

  it("tilts by dragging up and down anywhere, and falls if left flat", () => {
    const start = kiteFestival.create(0);
    const idle = { held: new Set<string>(), guess: null };
    const down = kiteFestival.step(start, { ...idle, pointer: { x: 500, y: 300, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    const dragged = kiteFestival.step(down, { ...idle, pointer: { x: 500, y: 220, down: true }, pressed: new Set() }, 1 / 60, 0);
    expect(dragged.tilt).toBe(start.tilt + 80 * TILT_PER_PIXEL);
    lost(runArcadeLevel(kiteFestival, 0, keys(kiteFestival, () => ["less-angle"]), 60), "flat");
  });
});

describe("Potion Racers", () => {
  const solve = (level: number): string[] => {
    const race = raceOf(level);
    const count = race.potions.length ** race.marbles.length;
    for (let code = 0; code < count; code += 1) {
      const pours = race.marbles.map((_, i) => race.potions[Math.floor(code / race.potions.length ** i) % race.potions.length]!);
      if (judgeRace(level, pours).ok) return pours;
    }
    throw new Error(`no solution for ${race.id}`);
  };

  it("wins every race by keyboard and can lose", () => {
    RACES.forEach((race, level) => {
      const target = solve(level);
      const result = runArcadeLevel(
        potionRacers,
        level,
        keys(potionRacers, (state: PotionState) => {
          if (state.phase !== "pouring") return [];
          if (state.pours[state.selected] !== target[state.selected]) return ["cycle"];
          if (state.pours.some((pour, i) => pour !== target[i])) return ["next"];
          return ["drop"];
        }),
        90,
      );
      won(result, race.id);
    });
    const stubborn = runArcadeLevel(potionRacers, 0, keys(potionRacers, (s: PotionState) => (s.phase === "pouring" ? ["drop"] : [])), 90);
    lost(stubborn, "as poured");
    expect(stubborn.state.tries).toBe(RACE_TRIES);
  });

  it("wins and loses the three laboratory levels taken from Honey Drop Race", () => everyCase(potionRacers, RACES.length, LAB_CASES, "drop"));
});

/** Offsets for each piece, in loading order, that never tip the hull past 15° and end level. */
function stow(voyage: Voyage, items: readonly { tonnes: number }[]): number[] {
  const reach = reachOf(voyage.hull);
  const offsets: number[] = [];
  const loads: Load[] = [];
  let moment = 0;
  for (const [index, item] of items.entries()) {
    const ideal = Math.max(-reach, Math.min(reach, -moment / item.tonnes));
    let offset = Math.round((index === items.length - 1 ? ideal : ideal === 0 ? 0 : ideal) * 10) / 10;
    while (Math.abs(hullCondition(voyage.hull, [...loads, { ...item, name: "", colour: "", offset }]).heel) > 14) offset = Math.round((offset - Math.sign(offset || 1) * 0.1) * 10) / 10;
    offsets.push(offset);
    loads.push({ ...item, name: "", colour: "", offset });
    moment += item.tonnes * offset;
  }
  return offsets;
}

describe("Pirate Cargo Ship", () => {
  const cratesFor = (tonnes: number) => {
    const list: number[] = [];
    for (let left = tonnes; left > 0; left -= CRATES[list[list.length - 1]!]!.tonnes) list.push(left >= 15 ? 2 : left >= 10 ? 1 : 0);
    return list;
  };

  it("wins every voyage and barge level by keyboard", () => {
    expect(VOYAGES).toHaveLength(20);
    VOYAGES.forEach((voyage, level) => {
      const crates = voyage.cargo ? null : cratesFor(voyage.targetTonnes);
      const items = voyage.cargo ?? crates!.map((index) => CRATES[index]!);
      const offsets = stow(voyage, items);
      const result = runArcadeLevel(
        pirateCargoShip,
        level,
        keys(pirateCargoShip, (state: PirateState) => {
          const index = state.placed.length;
          if (index >= items.length) return [];
          if (crates && state.crate !== crates[index]) return [state.crate < crates[index]! ? "up" : "down"];
          const gap = offsets[index]! - state.aim;
          return Math.abs(gap) > 0.05 ? [gap > 0 ? "more" : "less"] : ["load"];
        }),
        120,
      );
      won(result, `${voyage.id} ${offsets.join(" ")}`);
    });
  });

  it("capsizes a ship loaded all on one side, and places by dragging", () => {
    lost(runArcadeLevel(pirateCargoShip, 2, keys(pirateCargoShip, (s: PirateState) => (s.aim < reachOf(SHIP) ? ["more"] : ["load"])), 120), "one side");
    const drag = pirateCargoShip.step(pirateCargoShip.create(0), { held: new Set(), guess: null, pointer: { x: DECK.x + DECK.pixelsPerMetre, y: 200, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(drag.aim).toBeCloseTo(1, 5);
    expect(hullCondition(BARGE, []).draft).toBeCloseTo(40_000 / (1000 * 20 * 6), 6);
  });

  it("wins and loses the three floating levels taken from Floating Challenge", () => everyCase(pirateCargoShip, VOYAGES.length, FLOAT_CASES, "load"));
});

describe("Submarine Explorer", () => {
  /** Ask for a sinking speed toward the creature, and trim the ballast to get it. */
  const diver = (level: number) => (_time: number, state: SubState): ArcadePlanStep => {
    const stations = DIVES[level]!.stations;
    const target = stations[Math.min(state.station, stations.length - 1)]!.depth;
    const want = Math.max(-0.8, Math.min(0.8, (target - state.depth) / 8));
    const ballast = NEUTRAL_BALLAST + 157 * Math.sign(want) * want * want + 300 * (want - state.velocity);
    return { held: state.ballast < ballast - 2 ? ["flood"] : state.ballast > ballast + 2 ? ["blow"] : [] };
  };

  it("wins every dive by keyboard, and crushes or bumps a careless one", () => {
    DIVES.forEach((dive, level) => won(runArcadeLevel(submarineExplorer, level, diver(level), 700), dive.title));
    lost(runArcadeLevel(submarineExplorer, 2, () => ({ held: ["flood"] }), 700), "all flooded");
  });
});

describe("Paper Plane Contest", () => {
  const fold = (level: number) => {
    for (let aspect = 1; aspect <= 8.001; aspect += 0.1) {
      for (let angle = 0.1; angle <= 20; angle += 0.1) {
        const a = Math.round(aspect * 10) / 10;
        const b = Math.round(angle * 10) / 10;
        const distance = glide(level, a, b).distance;
        const [from, to] = CONTESTS[level]!.zone;
        if (distance >= from && distance <= to) return { aspect: a, angle: b };
      }
    }
    throw new Error(`no solution for ${level}`);
  };

  it("wins every contest by keyboard and runs out of paper", () => {
    CONTESTS.forEach((contest, level) => {
      const target = fold(level);
      won(
        runArcadeLevel(
          paperPlaneContest,
          level,
          keys(paperPlaneContest, (state: PlaneState) => {
            const { aspect, angle } = state.tune.values;
            if (Math.abs(aspect - target.aspect) > 0.05) return [aspect < target.aspect ? "longer" : "narrower"];
            if (Math.abs(angle - target.angle) > 0.05) return [angle < target.angle ? "nose-up" : "nose-down"];
            return ["throw"];
          }),
          120,
        ),
        contest.title,
      );
    });
    const poor = runArcadeLevel(paperPlaneContest, 1, keys(paperPlaneContest, () => ["throw"]), 60);
    lost(poor, "default plane");
    expect(poor.state.throws).toBe(THROWS);
  });
});

/** An autopilot that only presses the arrow keys. */
function autopilot(level: number) {
  const flight = FLIGHTS[level]!;
  return keys(flightSimulator, (state: FlyState) => {
    const { plane, tune } = state;
    const speed = Math.hypot(plane.vx, plane.vy);
    const target = flight.rings[state.ring];
    let throttle = tune.values.throttle;
    let pitch: number;
    if (plane.onGround && !state.flown) {
      throttle = 100;
      pitch = speed > 29 ? 12 : 0;
    } else {
      let path: number;
      if (target) {
        path = Math.atan2(target.height - plane.height, Math.max(60, target.x - plane.x));
        const want = target.slow ? target.slow - 2 : 36;
        throttle = flight.engine ? Math.max(0, Math.min(100, 28 + (want - speed) * 10 + path * 300)) : 0;
      } else {
        const aim = flight.landing![0] + 120;
        path = plane.height > 6 ? Math.atan2(-plane.height, Math.max(80, aim - plane.x)) : -0.03;
        throttle = flight.engine ? Math.max(0, Math.min(100, plane.height > 6 ? 20 + (33 - speed) * 8 + path * 200 : 0)) : 0;
        if (!flight.engine) path = plane.height > 6 ? -0.075 : -0.03;
      }
      path = Math.max(-0.16, Math.min(0.16, path));
      const lift = calculateRequiredLiftCoefficient(LIGHT_PLANE.mass, Math.max(27, speed), LIGHT_PLANE.wingArea) / calculateLiftSlope(LIGHT_PLANE.aspectRatio);
      pitch = ((path + lift) * 180) / Math.PI;
    }
    const wanted = Math.round(pitch * 2) / 2;
    const engine = Math.round(throttle / 5) * 5;
    return [
      wanted > tune.values.pitch ? "nose-up" : wanted < tune.values.pitch ? "nose-down" : null,
      flight.engine && engine > tune.values.throttle ? "more-engine" : flight.engine && engine < tune.values.throttle ? "less-engine" : null,
    ];
  });
}

describe("Flight Simulator", () => {
  it("can fly every level by keyboard", () => {
    FLIGHTS.forEach((flight, level) => {
      const result = runArcadeLevel(flightSimulator, level, autopilot(level), 160);
      const p = result.state.plane;
      won(result, `${flight.id} x=${p.x.toFixed(0)} h=${p.height.toFixed(1)} v=${p.vx.toFixed(1)} ring=${result.state.ring} td=${result.state.touchdown}`);
    });
  });

  it("fails a plane left alone", () => {
    for (const level of FLIGHTS.keys()) {
      const result = runArcadeLevel(flightSimulator, level, () => ({}), 160);
      lost(result, FLIGHTS[level]!.id);
    }
  });
});

describe("Pipe Puzzle", () => {
  const solutions = (level: number) => {
    const entry = PIPE_LEVELS[level]!;
    return Array.from({ length: entry.rack.length ** entry.gaps }, (_, code) => Array.from({ length: entry.gaps }, (_gap, i) => Math.floor(code / entry.rack.length ** i) % entry.rack.length)).filter((pieces) => runPipes(entry, pieces.map((i) => entry.rack[i]!)).ok);
  };

  it("wins every pipeline by keyboard, and three wrong tries lose it", () => {
    PIPE_LEVELS.forEach((entry, level) => {
      const target = solutions(level)[0];
      expect(target, entry.id).toBeDefined();
      const result = runArcadeLevel(
        pipePuzzle,
        level,
        keys(pipePuzzle, (state: PipeState) => {
          if (state.pieces[state.selected] !== target![state.selected]) return ["fit"];
          if (state.pieces.some((piece, i) => piece !== target![i])) return ["next"];
          return ["open"];
        }),
        60,
      );
      won(result, entry.id);
      expect(result.stars).toBe(3);
    });
    // The first piece on the rack is never the answer.
    const wrong = runArcadeLevel(pipePuzzle, 0, keys(pipePuzzle, (s: PipeState) => (s.pieces[0]! < 0 ? ["fit"] : ["open"])), 60);
    lost(wrong, "wrong piece");
    expect(wrong.state.tries).toBe(TRIES);
  });
});
