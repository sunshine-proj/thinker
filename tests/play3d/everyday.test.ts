import { describe, expect, it } from "vitest";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { PHYSICS_WORLDS } from "../../src/data/games/gameCatalog";
import { RETIRED_STICKER_PAGES } from "../../src/features/arcade/retiredStickers";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { basketballChallenge, COURTS, MAX_SHOTS, courtOf, KNOBS as HOOP, type HoopState } from "../../src/features/games3d/basketball-challenge/rules";
import { BOUNCE_CASES } from "../../src/features/games3d/basketball-challenge/cases";
import { GEAR_CASES } from "../../src/features/games3d/bike-downhill/cases";
import { bikeDownhill, type BikeState } from "../../src/features/games3d/bike-downhill/rules";
import { CAR_CASES } from "../../src/features/games3d/egg-crash-buddies/cases";
import { CRASH_TESTS, CRUMPLE_ORDER, crashOutcome, createCrashTest, eggCrashBuddies, setupCost, stepCrash, type CarSetup, type EggState } from "../../src/features/games3d/egg-crash-buddies/rules";
import { RIDE_CASES } from "../../src/features/games3d/roller-coaster/cases";
import { rollerCoaster, type CoasterState } from "../../src/features/games3d/roller-coaster/rules";
import { PHONE_CASES } from "../../src/features/games3d/sensor-spy-robot/cases";
import { MUSEUMS, PALETTE_Y, PROGRAM, RUN_TRIES, createSpy, paletteX, programY, sensorSpyRobot, stepSpy, type BlockId, type SpyState } from "../../src/features/games3d/sensor-spy-robot/rules";
import { COURSES, KNOBS as SKATE, MAX_LOOP_G, courseOf, createSkate, dropInSpeed, skatePark, stepSkate, type SkateState } from "../../src/features/games3d/skate-park/rules";
import { TENNIS_CASES } from "../../src/features/games3d/tennis-physics/cases";
import { KNOBS as TENNIS, POINTS, playStroke, pointOf, tennisPhysics, type Stroke, type TennisState } from "../../src/features/games3d/tennis-physics/rules";
import { GARDENS, KNOBS as WATER, simulateThrow, surfaceAt, waterBalloonFight, type WaterState } from "../../src/features/games3d/water-balloon-fight/rules";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN, type ArcadeRules } from "../../src/game-engine/play3d/arcadeTypes";
import { MIGRATIONS, replacementPath, retiredWorldLinks } from "../../src/game-engine/progression/migration";
import { PENDING_MERGES, PENDING_REBUILDS } from "../../src/game-engine/progression/pendingMigrations";
import type { Knob } from "../../src/game-engine/play3d/stageTune";
import type { TuneCase } from "../../src/game-engine/play3d/tuneCase";

/** ROADMAP tasks 316–319: every Everyday game, played with the keyboard alone. */

/** The key (biggest step that does not overshoot) that brings a knob towards a target, or null when there. */
function keyTowards(knob: Knob, value: number, target: number): string | null {
  const off = target - value;
  const keys = [...knob.keys].sort((a, b) => b[2] - a[2]);
  const smallest = keys[keys.length - 1]!;
  if (Math.abs(off) < smallest[2] / 2) return null;
  const [less, more] = keys.find((key) => key[2] <= Math.abs(off) + 1e-9) ?? smallest;
  return off > 0 ? more : less;
}

/** Presses (or holds, for a held action) the chosen action every other step, so each press counts once. */
function tapper<State>(rules: ArcadeRules<State>, choose: (state: State) => string | null) {
  let rest = false;
  return (_time: number, state: State): ArcadePlanStep => {
    rest = !rest;
    const id = rest ? choose(state) : null;
    if (!id) return { held: [] };
    return rules.actions.find((action) => action.id === id)!.hold ? { held: [id] } : { held: [], press: [id] };
  };
}

type Lab = { readonly lab: { readonly tune: { readonly values: { readonly value: number } } } | null };

/** Sets a merged calculation level to a value with the keys, then tests it. */
function tryCase<State extends Lab>(rules: ArcadeRules<State>, level: number, entry: TuneCase, target: number, test: string) {
  return runArcadeLevel(rules, level, tapper(rules, (state) => keyTowards(entry.knobs.value, state.lab!.tune.values.value, target) ?? test), 120);
}

function checkCases<State extends Lab>(rules: ArcadeRules<State>, first: number, cases: readonly TuneCase[], test: string) {
  cases.forEach((entry, i) => {
    const level = first + i;
    expect(rules.levels[level]!.id).toBe(entry.id);
    const right = tryCase(rules, level, entry, entry.answer, test);
    expect(right.verdict.status, `${rules.id} ${entry.id}: ${right.verdict.message}`).toBe("won");
    expect(right.stars).toBe(3);
    // The starting value is not the answer: testing it again and again loses.
    const wrong = tryCase(rules, level, entry, entry.start.value, test);
    expect(wrong.verdict.status, `${rules.id} ${entry.id} start`).toBe("lost");
    expect(entry.explain(entry.answer).length).toBeGreaterThan(0);
  });
}

describe("Skate Park", () => {
  /** A height and kicker that wins a course, on the knob steps. */
  function solve(level: number): { height: number; kicker: number } {
    const course = courseOf(level);
    for (let h = 0.5; h <= 6; h += 0.05) {
      for (let kicker = 15; kicker <= 60; kicker += 5) {
        const height = Number(h.toFixed(2));
        const speed = dropInSpeed(height);
        if (course.kind === "loop") {
          if (speed ** 2 >= 5.2 * 9.81 * 1.5 && 1 + speed ** 2 / (9.81 * 1.5) <= MAX_LOOP_G - 0.3) return { height, kicker: 30 };
          continue;
        }
        const angle = (kicker * Math.PI) / 180;
        const range = (speed ** 2 * Math.sin(2 * angle)) / 9.81;
        const time = (2 * speed * Math.sin(angle)) / 9.81;
        if (Math.abs(range - (course.landFrom! + course.landTo!) / 2) < (course.landTo! - course.landFrom!) / 4 && time >= (course.airtime ?? 0) + 0.02) return { height, kicker };
      }
    }
    throw new Error(`No run for ${course.title}`);
  }

  it("wins all ten courses with the keys", () => {
    COURSES.forEach((course, level) => {
      const { height, kicker } = solve(level);
      const result = runArcadeLevel(skatePark, level, tapper(skatePark, (state: SkateState) => keyTowards(SKATE.height, state.tune.values.height, height) ?? (course.kind === "loop" ? null : keyTowards(SKATE.kicker, state.tune.values.kicker, kicker)) ?? "go"), 120);
      expect(result.verdict.status, `${course.title}: ${result.verdict.message}`).toBe("won");
    });
  });

  it("crashes when the first jump is dropped into without raising the ramp", () => {
    const result = runArcadeLevel(skatePark, 0, tapper(skatePark, (state: SkateState) => (state.phase === "ready" ? "go" : null)), 60);
    expect(result.verdict.status).toBe("lost");
    expect(result.verdict.message).toMatch(/short of the deck/);
  });

  it("falls off the loop from too low and squashes the skater from too high", () => {
    for (const [height, words] of [[2, /Fell off/], [6, /Too fast/]] as const) {
      let state = createSkate(2);
      state = { ...state, tune: { ...state.tune, values: { height, kicker: 30 } } };
      state = stepSkate(state, { pointer: null, held: new Set(), pressed: new Set(["go"]), guess: null }, 1 / 120, 2);
      for (let i = 0; i < 1200; i += 1) state = stepSkate(state, { pointer: null, held: new Set(), pressed: new Set(), guess: null }, 1 / 120, 2);
      expect(state.phase).toBe("crashed");
      expect(state.message).toMatch(words);
    }
  });
});

describe("Water Balloon Fight", () => {
  /** A throw that splashes the bucket at `target`, on the knob steps. */
  function throwAt(level: number, target: number) {
    const garden = GARDENS[level]!;
    for (let angle = 40; angle <= 85; angle += 1) {
      for (let s = 2; s <= 14; s += 0.1) {
        const speed = Number(s.toFixed(1));
        const landing = simulateThrow(level, speed, angle);
        if (landing.kind === "ground" && Math.abs(landing.x - target) < 0.4 && Math.abs(landing.y - surfaceAt(garden, target)) < 0.01) return { angle, speed };
      }
    }
    throw new Error(`${garden.title}: no throw reaches ${target} m`);
  }

  it("soaks every bucket in all ten gardens with the keys", () => {
    GARDENS.forEach((garden, level) => {
      const throws = garden.targets.map((target) => throwAt(level, target));
      const result = runArcadeLevel(waterBalloonFight, level, tapper(waterBalloonFight, (state: WaterState) => {
        if (state.balloon) return null;
        const aim = throws[state.splashed.indexOf(false)]!;
        return keyTowards(WATER.angle, state.tune.values.angle, aim.angle) ?? keyTowards(WATER.speed, state.tune.values.speed, aim.speed) ?? "throw";
      }), 240);
      expect(result.verdict.status, `${garden.title}: ${result.verdict.message}`).toBe("won");
      expect(result.stars).toBe(3);
    });
  });

  it("runs out of balloons when every throw is the same poor one", () => {
    const result = runArcadeLevel(waterBalloonFight, 1, tapper(waterBalloonFight, (state: WaterState) => (state.balloon ? null : "throw")), 120);
    expect(result.verdict.status).toBe("lost");
  });
});

describe("Basketball Challenge", () => {
  const shoot = (level: number, angle: number, speed: number) =>
    runArcadeLevel(basketballChallenge, level, tapper(basketballChallenge, (state: HoopState) => (state.ball ? null : (keyTowards(HOOP.angle, state.tune.values.angle, angle) ?? keyTowards(HOOP.speed, state.tune.values.speed, speed) ?? "shoot"))), 200);

  it("scores from all ten courts with the keys", () => {
    COURTS.forEach((court, level) => {
      const rise = 1.05;
      let found = false;
      for (let angle = 45; angle <= 75 && !found; angle += 2.5) {
        const radians = (angle * Math.PI) / 180;
        const lift = court.distance * Math.tan(radians) - rise;
        if (lift <= 0) continue;
        const speed = Math.round(Math.sqrt((9.81 * court.distance ** 2) / (2 * Math.cos(radians) ** 2 * lift)) / 0.05) * 0.05;
        if (speed > 12) continue;
        found = shoot(level, angle, speed).verdict.status === "won";
      }
      expect(found, court.title).toBe(true);
    });
  });

  it("is lost after six misses, and wins the two bounce levels", () => {
    const miss = shoot(0, 50, 5);
    expect(miss.verdict.status).toBe("lost");
    expect(miss.state.shots).toBe(MAX_SHOTS);
    expect(courtOf(0).distance).toBe(4.2);
    checkCases(basketballChallenge, COURTS.length, BOUNCE_CASES, "shoot");
  });
});

describe("Tennis Physics", () => {
  /** A swing that wins a stroke: the one in the middle of those that do. */
  function swingFor(stroke: Stroke) {
    const ok: { speed: number; angle: number }[] = [];
    for (let angle = -12; angle <= 55 && ok.length < 12; angle += stroke.angle === null ? 1 : 100) {
      for (let s = 8; s <= 60 && ok.length < 12; s += stroke.speed === null ? 0.4 : 100) {
        const speed = stroke.speed ?? Number(s.toFixed(1));
        const tried = stroke.angle ?? angle;
        if (playStroke(stroke, speed, tried).ok) ok.push({ speed, angle: tried });
      }
    }
    // Serve levels with a fixed speed have a narrow window of angles: look finer.
    if (!ok.length && stroke.speed !== null) for (let angle = -12; angle <= 5; angle += 0.25) if (playStroke(stroke, stroke.speed, angle).ok) ok.push({ speed: stroke.speed, angle });
    expect(ok.length, JSON.stringify(stroke)).toBeGreaterThan(0);
    return ok[Math.floor(ok.length / 2)]!;
  }

  it("wins every serve and rally with the keys", () => {
    POINTS.forEach((point, level) => {
      const swings = point.strokes.map(swingFor);
      const result = runArcadeLevel(tennisPhysics, level, tapper(tennisPhysics, (state: TennisState) => {
        const aim = swings[state.stroke];
        if (state.shot || !aim) return null;
        const stroke = point.strokes[state.stroke]!;
        return (stroke.speed === null ? keyTowards(TENNIS.speed, state.tune.values.speed, aim.speed) : null) ?? (stroke.angle === null ? keyTowards(TENNIS.angle, state.tune.values.angle, aim.angle) : null) ?? "hit";
      }), 600);
      expect(result.verdict.status, `${point.id}: ${result.verdict.message}`).toBe("won");
      expect(result.stars, point.id).toBe(3);
    });
  });

  it("faults into the net, loses when the balls run out, and drag shortens the flight", () => {
    const stroke = pointOf(0).strokes[0]!;
    expect(playStroke(stroke, 15, -6).message).toMatch(/net|Short/);
    const lost = runArcadeLevel(tennisPhysics, 0, tapper(tennisPhysics, (state: TennisState) => (state.shot ? null : "hit")), 200);
    expect(lost.verdict.status).toBe("lost");
    const withAir = playStroke(stroke, 50, -6);
    const without = playStroke({ ...stroke, air: false }, 50, -6);
    expect(without.path[without.landed]!.x).toBeGreaterThan(withAir.path[withAir.landed]!.x);
    checkCases(tennisPhysics, POINTS.length, TENNIS_CASES, "hit");
  });
});

describe("Egg Crash Buddies", () => {
  const setups: CarSetup[] = CRUMPLE_ORDER.flatMap((crumple) => [false, true].flatMap((seatbelt) => [false, true].map((airbag) => ({ crumple, seatbelt, airbag }))));

  it("saves the eggs in all eight crash tests with the number keys", () => {
    CRASH_TESTS.forEach((test, level) => {
      const good = setups.find((setup) => setupCost(setup) <= test.budget && CRUMPLE_ORDER.indexOf(setup.crumple) <= CRUMPLE_ORDER.indexOf(test.maxCrumple) && crashOutcome(level, setup).every((egg) => !egg.cracked))!;
      expect(good, test.id).toBeTruthy();
      const result = runArcadeLevel(eggCrashBuddies, level, tapper(eggCrashBuddies, (state: EggState) => {
        if (state.phase !== "building") return null;
        if (state.setup.crumple !== good.crumple) return "crumple";
        if (state.setup.seatbelt !== good.seatbelt) return "seatbelt";
        if (state.setup.airbag !== good.airbag) return "airbag";
        return "crash";
      }), 120);
      expect(result.verdict.status, `${test.id}: ${result.verdict.message}`).toBe("won");
    });
  });

  it("will not crash an over-budget car", () => {
    const press = (id: string) => ({ pointer: null, held: new Set<string>(), pressed: new Set([id]), guess: null });
    let state = createCrashTest(2);
    for (const id of ["airbag", "seatbelt", "crash"]) state = stepCrash(state, press(id), 1 / 60, 2);
    expect(state.phase).toBe("building");
    expect(state.message).toMatch(/Over budget/);
  });

  it("cracks the bare egg, and passes the three car tests", () => {
    const lost = runArcadeLevel(eggCrashBuddies, 0, tapper(eggCrashBuddies, (state: EggState) => (state.phase === "building" ? "crash" : null)), 120);
    expect(lost.verdict.status).toBe("lost");
    checkCases(eggCrashBuddies, CRASH_TESTS.length, CAR_CASES, "crash");
  });
});

describe("Sensor Spy Robot", () => {
  const PROGRAMS: readonly (readonly BlockId[])[] = [
    ["echo-near", "left", "left", "echo-near"],
    ["echo-near", "right", "echo-near", "left", "left", "echo-near", "left", "echo-near"],
    ["echo-far", "left", "left", "echo-near"],
    ["wait-dark", "echo-near", "left", "left", "wait-dark", "echo-near"],
    ["forward", "forward", "climb", "left", "left", "echo-near"],
    ["right", "echo-near", "left", "echo-near", "left", "echo-near", "left", "forward"],
    ["wait-dark", "echo-near", "right", "echo-near", "right", "wait-dark", "echo-near", "left", "left", "forward"],
    ["wait-dark", "echo-near", "right", "echo-near", "right", "forward", "forward", "climb", "echo-near"],
  ];
  const press = (id: string) => ({ pointer: null, held: new Set<string>(), pressed: new Set([id]), guess: null });
  const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };

  it("solves every museum within its block limit with the keys", () => {
    MUSEUMS.forEach((museum, level) => {
      const program = PROGRAMS[level]!;
      expect(program.length, museum.id).toBeLessThanOrEqual(museum.slots);
      const presses = [...program.map((id) => `add-${id}`), "run"];
      const result = runArcadeLevel(sensorSpyRobot, level, (_time, state) => (state.phase === "coding" && presses.length ? { press: [presses.shift()!] } : {}), 70);
      expect(result.verdict.status, `${museum.id}: ${result.verdict.message}`).toBe("won");
    });
  });

  it("explains each way to fail and loses after three runs", () => {
    const failure = (level: number, program: readonly BlockId[]) => {
      let state = createSpy(level);
      for (const block of program) state = stepSpy(state, press(`add-${block}`), 1 / 60, level);
      state = stepSpy(state, press("run"), 1 / 60, level);
      for (let i = 0; i < 60 * 70 && state.phase === "running"; i += 1) state = stepSpy(state, idle, 1 / 60, level);
      return state.failure ?? "";
    };
    expect(failure(1, ["echo-near", "forward"])).toMatch(/Clang/);
    expect(failure(3, ["echo-near"])).toMatch(/Spotted/);
    expect(failure(5, ["echo-near"])).toMatch(/tipped over/);
    expect(failure(2, ["echo-near", "left", "left", "echo-near"])).toMatch(/rolled past/);
    const lost = runArcadeLevel(sensorSpyRobot, 1, (_time, state) => (state.phase !== "coding" ? {} : state.program.length ? { press: ["run"] } : { press: ["add-forward"] }), 120);
    expect(lost.verdict.status).toBe("lost");
    expect(lost.state.tries).toBe(RUN_TRIES);
  });

  it("builds the program by tapping the blocks on the floor, and a tap on a line removes it", () => {
    let state: SpyState = createSpy(0);
    state = stepSpy(state, { ...idle, pointer: { x: paletteX(MUSEUMS[0]!, 0), y: PALETTE_Y, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.program).toEqual(["forward"]);
    state = stepSpy(state, { ...idle, pointer: { x: PROGRAM.x, y: programY(0), down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.program).toEqual([]);
  });

  it("passes the phone cases", () => checkCases(sensorSpyRobot, MUSEUMS.length, PHONE_CASES, "run"));
});

describe("merged rides and gears", () => {
  it("Roller Coaster passes the three park rides", () => checkCases<CoasterState>(rollerCoaster, 10, RIDE_CASES, "go"));
  it("Bike Downhill passes the three gearing levels", () => checkCases<BikeState>(bikeDownhill, 12, GEAR_CASES, "release"));
});

describe("Everyday world sign-off (task 319)", () => {
  const REBUILT = [
    [skatePark, 10], [waterBalloonFight, 10], [basketballChallenge, 12], [tennisPhysics, 12], [eggCrashBuddies, 11], [sensorSpyRobot, 11], [rollerCoaster, 13], [bikeDownhill, 15],
  ] as const;

  it("lists each game in 3D with the right levels, theme and loader, and every level can be described", () => {
    for (const [rules, count] of REBUILT) {
      const entry = ARCADE_GAMES.find((game) => game.id === rules.id)!;
      expect(entry.engine, rules.id).toBe("3d");
      expect(entry.levelCount, rules.id).toBe(count);
      expect(rules.levels, rules.id).toHaveLength(count);
      expect(new Set(rules.levels.map((level) => level.id)).size, rules.id).toBe(count);
      expect(entry.theme, rules.id).toBe(rules.theme);
      expect(GAME_3D_LOADERS[rules.id], rules.id).toBeTruthy();
      expect(rules.science.assumptions.length, rules.id).toBeGreaterThan(80);
      rules.levels.forEach((_, level) => {
        const state = (rules as ArcadeRules<unknown>).create(level);
        expect((rules as ArcadeRules<unknown>).describe(state, { pointer: null, held: new Set(), pressed: new Set(), guess: null }, level).length, `${rules.id}@${level}`).toBeGreaterThan(20);
        expect(rules.science.explain(state as never, level).length, `${rules.id}@${level}`).toBeGreaterThan(0);
      });
    }
  });

  it("still teaches every topic the world taught, in the world's own list", () => {
    const topics = new Set(PHYSICS_WORLDS.find((world) => world.id === "everyday")!.entries.flatMap((entry) => entry.topics));
    for (const topic of ["circular-motion", "sensors", "momentum", "transportation", "household-physics", "heat", "sports-physics", "work-power", "energy", "friction", "forces"]) expect(topics.has(topic), topic).toBe(true);
    for (const entry of PHYSICS_WORLDS.find((world) => world.id === "everyday")!.entries) expect(entry.path.startsWith("/games/") || entry.path.startsWith("/experiments/"), entry.path).toBe(true);
  });

  it("forwards old ids and addresses, keeps old stickers, and leaves nothing waiting", () => {
    const links = new Map(retiredWorldLinks());
    for (const [from, to] of [["amusement-park-physics", "roller-coaster"], ["smartphone-detective", "sensor-spy-robot"], ["car-safety-engineer", "egg-crash-buddies"], ["bicycle-physics", "bike-downhill"]] as const) {
      expect(links.get(`worlds/everyday/${from}`)).toBe(`/games/${to}`);
      expect(replacementPath(from)).toBe(`/games/${to}`);
    }
    expect(links.get("worlds/everyday/tennis-physics")).toBe("/games/tennis-physics");
    expect(links.get("worlds/everyday/basketball-challenge/live")).toBe("/games/basketball-challenge");
    expect(replacementPath("basketball-challenge-arcade")).toBe("/games/basketball-challenge");
    expect(MIGRATIONS.merged["basketball-challenge-arcade"]!.level!(7)).toBe(7);
    expect(RETIRED_STICKER_PAGES.some((page) => page.id === "basketball-challenge-arcade")).toBe(true);
    expect(Object.keys(PENDING_MERGES)).toEqual([]);
    expect(Object.keys(PENDING_REBUILDS)).toEqual([]);
    const crash = CHALLENGES.find((challenge) => challenge.id === "crash-test")!;
    expect(crash.requirement).toMatchObject({ kind: "game-level", gameId: "egg-crash-buddies", level: 11 });
  });
});
