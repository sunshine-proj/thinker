import { describe, expect, it } from "vitest";
import { ARCADE_GAMES, isLiveArcadeGame } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeGameDefinition } from "../../src/game-engine/arcade/arcadeTypes";
import { GOLF_HOLES, createGolf, golfHoleOf, guessAnswer, miniGolfPlanet, playShot, stepGolf, toStage, type GolfState } from "../../src/features/arcade-games/miniGolfPlanet";
import { CRASH_TESTS, CRUMPLE_ORDER, crashOutcome, createCrashTest, eggCrashBuddies, setupCost, stepCrash, type CarSetup, type EggState } from "../../src/features/arcade-games/eggCrashBuddies";
import { BLOCKS, MUSEUMS, createSpy, sensorSpyRobot, startWallSpot, stepSpy, type BlockId, type SpyState } from "../../src/features/arcade-games/sensorSpyRobot";
import { BRIDGE_SITES, createBridge, pegIndex, pegsOf, referenceDesign, stepBridge, testBridge, treehouseBridges, type BridgeState } from "../../src/features/arcade-games/treehouseBridges";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const press = (...ids: string[]) => ({ ...idle, pressed: new Set(ids) });

describe("arcade catalog for the everyday games", () => {
  it("lists the four everyday games with the right level counts", () => {
    const entries = ARCADE_GAMES.filter((game) => game.worldId === "everyday" && !isLiveArcadeGame(game.id));
    expect(entries.map((game) => game.id).sort()).toEqual(["egg-crash-buddies", "mini-golf-planet", "sensor-spy-robot", "treehouse-bridges"]);
    for (const definition of [miniGolfPlanet, eggCrashBuddies, sensorSpyRobot, treehouseBridges] as const) {
      expect(entries.find((game) => game.id === definition.id)?.levelCount, definition.id).toBe(definition.levels.length);
    }
  });
});

describe("Mini Golf Planet", () => {
  /** Shots per hole as (degrees turned from "straight at the flag", speed in 0.05 m/s steps). */
  const SHOTS: readonly (readonly (readonly [number, number])[])[] = [
    [[-39, 70]],
    [[-50, 78], [-163, 78]],
    [[-65, 78]],
    [[-29, 78], [-155, 42]],
    [[-14, 62]],
    [[-38, 74]],
    [[-180, 46]],
    [[0, 62]],
    [[25, 62], [-149, 78], [-111, 58]],
    [[62, 78], [-6, 26]],
  ];
  const AIM_STEP = Math.PI / 180;

  /** Presses the aim and strength keys exactly as a player would, then putts. */
  const golfer = (level: number) => (_t: number, state: GolfState): ArcadePlanStep => {
    if (state.phase !== "aim") return {};
    const shot = SHOTS[level]![state.strokes];
    if (!shot) return {};
    const [turn, steps] = shot;
    const hole = golfHoleOf(level);
    const base = Math.atan2(hole.course.hole.y - state.ball.y, hole.course.hole.x - state.ball.x);
    let target = base;
    for (let i = 0; i < Math.abs(turn); i += 1) target += turn < 0 ? -AIM_STEP : AIM_STEP;
    const speed = Math.round(steps * 5) / 100;
    if (Math.abs(state.angle - target) > AIM_STEP / 2) return { press: [state.angle < target ? "right" : "left"] };
    if (Math.abs(state.speed - speed) > 0.025) return { press: [state.speed < speed ? "harder" : "softer"] };
    return { press: ["putt"] };
  };

  it("every hole can be holed within par using the keys", () => {
    GOLF_HOLES.forEach((hole, level) => {
      const result = runArcadeLevel(miniGolfPlanet, level, golfer(level), 200);
      won(result, hole.id);
      expect(result.state.strokes).toBeLessThanOrEqual(hole.par);
      expect(result.stars).toBe(2);
    });
  });

  it("putting too hard skips over the cup; a water shot costs a stroke and returns the ball", () => {
    const straight = golfHoleOf(0);
    const angle = Math.atan2(straight.course.hole.y - straight.tee.y, straight.course.hole.x - straight.tee.x);
    // Too fast: it skips over the cup on the way past (it may still drop in later after a bounce off the back wall).
    expect(playShot(0, straight.tee, angle, 4, 2.2).holed).toBe(false);
    expect(playShot(0, straight.tee, angle, 4, 2.2).rest.x).toBeGreaterThan(straight.course.hole.x);
    const water = GOLF_HOLES.findIndex((h) => h.id === "water-hazard");
    const pond = golfHoleOf(water);
    expect(playShot(water, pond.tee, Math.atan2(-1, 1), 3).water).toBe(true);
    let state = createGolf(water);
    state = { ...state, angle: Math.atan2(-1, 1), speed: 3 };
    state = stepGolf(state, press("putt"), 1 / 60, water);
    for (let i = 0; i < 600 && state.phase === "rolling"; i += 1) state = stepGolf(state, idle, 1 / 60, water);
    expect(state.strokes).toBe(2);
    expect(state.ball.x).toBe(pond.tee.x);
    expect(state.message).toMatch(/Splash/);
  });

  it("the same putt rolls about six times further on the Moon", () => {
    const moon = GOLF_HOLES.findIndex((h) => h.id === "moon-hole");
    const start = { x: 1.2, y: 2.9 };
    const earth = playShot(0, start, 0, 0.8).rest.x - start.x;
    const lunar = playShot(moon, start, 0, 0.8).rest.x - start.x;
    expect(lunar / earth).toBeCloseTo(9.80665 / 1.62, 0);
  });

  it("pull back from the ball and let go to putt; too many strokes loses", () => {
    let state = createGolf(0);
    const ball = toStage(state.ball);
    state = stepGolf(state, { ...idle, pointer: { ...ball, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepGolf(state, { ...idle, pointer: { x: ball.x - 100, y: ball.y, down: true } }, 1 / 60, 0);
    expect(state.speed).toBeCloseTo(1.5, 6);
    expect(state.angle).toBeCloseTo(0, 6);
    state = stepGolf(state, { ...idle, pointer: { x: ball.x - 100, y: ball.y, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    expect(state.phase).toBe("rolling");
    const flub = runArcadeLevel(miniGolfPlanet, 0, (_t, s) => (s.phase === "aim" ? (s.speed > 0.3 ? { press: ["softer"] } : { press: ["putt"] }) : {}), 400);
    expect(flub.verdict.status).toBe("lost");
    expect(guessAnswer(0).x).toBeGreaterThan(toStage(golfHoleOf(0).tee).x);
  });
});

describe("Egg Crash Buddies", () => {
  const fitter = (target: CarSetup) => (_t: number, state: EggState): ArcadePlanStep => {
    if (state.phase !== "building") return {};
    if (state.setup.crumple !== target.crumple) return { press: ["crumple"] };
    if (state.setup.seatbelt !== target.seatbelt) return { press: ["seatbelt"] };
    if (state.setup.airbag !== target.airbag) return { press: ["airbag"] };
    return { press: ["crash"] };
  };
  function winners(level: number): CarSetup[] {
    const test = CRASH_TESTS[level]!;
    const found: CarSetup[] = [];
    for (const crumple of CRUMPLE_ORDER.slice(0, CRUMPLE_ORDER.indexOf(test.maxCrumple) + 1)) {
      for (const seatbelt of [false, true]) {
        for (const airbag of [false, true]) {
          const setup = { crumple, seatbelt, airbag };
          if (setupCost(setup) <= test.budget && crashOutcome(level, setup).every((o) => !o.cracked)) found.push(setup);
        }
      }
    }
    return found;
  }

  it("every test can be passed within budget, and the starting car always cracks an egg", () => {
    CRASH_TESTS.forEach((test, level) => {
      const found = winners(level);
      expect(found.length, test.id).toBeGreaterThan(0);
      expect(crashOutcome(level, test.start).some((o) => o.cracked), test.id).toBe(true);
      const result = runArcadeLevel(eggCrashBuddies, level, fitter(found[0]!), 30);
      won(result, test.id);
      expect(result.stars).toBe(2);
    });
    // The hardest test has exactly one answer: everything.
    expect(winners(CRASH_TESTS.length - 1)).toEqual([{ crumple: "long", seatbelt: true, airbag: true }]);
  });

  it("an unbelted egg doesn't benefit from the crumple zone, and crashing three times bare loses", () => {
    const bare = crashOutcome(3, { crumple: "none", seatbelt: false, airbag: false })[0]!;
    const crumpled = crashOutcome(3, { crumple: "long", seatbelt: false, airbag: false })[0]!;
    expect(crumpled.crash.averageForce).toBe(bare.crash.averageForce);
    expect(bare.crash.impulse).toBeCloseTo(crashOutcome(3, { crumple: "long", seatbelt: true, airbag: true })[0]!.crash.impulse, 12);
    const result = runArcadeLevel(eggCrashBuddies, 0, (_t, s) => (s.phase === "building" ? { press: ["crash"] } : {}), 40);
    expect(result.verdict.status).toBe("lost");
    expect(result.verdict.message).toMatch(/dashboard/);
  });

  it("an over-budget car can't be crashed; tapping the parts changes them", () => {
    let state = createCrashTest(2);
    state = stepCrash(state, press("airbag"), 1 / 60, 2);
    state = stepCrash(state, press("seatbelt"), 1 / 60, 2);
    expect(setupCost(state.setup)).toBe(3);
    state = stepCrash(state, press("crash"), 1 / 60, 2);
    expect(state.phase).toBe("building");
    expect(state.message).toMatch(/Over budget/);
    state = stepCrash(state, { ...idle, pointer: { x: 440, y: 370, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 2);
    expect(state.setup.crumple).toBe("short");
    state = stepCrash(state, { ...idle, pointer: { x: 440, y: 370, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 2);
    expect(state.setup.crumple).toBe("none");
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
  const coder = (program: readonly BlockId[]) => {
    const presses = [...program.map((id) => `add-${id}`), "run"];
    return (_t: number, state: SpyState): ArcadePlanStep => (state.phase === "coding" && presses.length ? { press: [presses.shift()!] } : {});
  };

  it("every museum can be solved within its block limit", () => {
    MUSEUMS.forEach((museum, level) => {
      const program = PROGRAMS[level]!;
      expect(program.length, museum.id).toBeLessThanOrEqual(museum.slots);
      expect(program.every((block) => museum.blocks.includes(block)), museum.id).toBe(true);
      const result = runArcadeLevel(sensorSpyRobot, level, coder(program), 70);
      won(result, museum.id);
      expect(result.stars).toBe(2);
    });
  });

  const failure = (level: number, program: readonly BlockId[]) => {
    let state = createSpy(level);
    for (const block of program) state = stepSpy(state, press(`add-${block}`), 1 / 60, level);
    state = stepSpy(state, press("run"), 1 / 60, level);
    for (let i = 0; i < 60 * 70 && state.phase === "running"; i += 1) state = stepSpy(state, idle, 1 / 60, level);
    return state.failure ?? "";
  };

  it("explains each way to fail: bumping, being spotted, tipping, and rolling past the painting", () => {
    expect(failure(1, ["echo-near", "forward"])).toMatch(/Clang/);
    expect(failure(3, ["echo-near"])).toMatch(/Spotted/);
    expect(failure(5, ["echo-near"])).toMatch(/tipped over/);
    expect(failure(2, ["echo-near", "left", "left", "echo-near"])).toMatch(/rolled past/);
    expect(failure(0, ["forward"])).toMatch(/before Pip picked up/);
  });

  it("is lost after three failed runs, and the verdict keeps the last reason", () => {
    // Keyboard only: add one Forward block, then press Run whenever Pip is back at the start.
    const result = runArcadeLevel(sensorSpyRobot, 1, (_t, state) => (state.phase !== "coding" ? {} : state.program.length ? { press: ["run"] } : { press: ["add-forward"] }), 120);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.tries).toBe(3);
    expect(result.verdict.message).toMatch(/^Out of tries\. The program ended before Pip picked up/);
  });

  it("the guess is the wall the first echo bounced off; tapping blocks builds the program", () => {
    const spot = startWallSpot(0);
    expect(spot.x).toBeGreaterThan(400);
    let state = createSpy(0);
    state = stepSpy(state, { ...idle, pointer: { x: 70, y: 500, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.program).toEqual(["forward"]);
    state = stepSpy(state, { ...idle, pointer: { x: 830, y: 110, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.program).toEqual([]);
    expect(Object.keys(BLOCKS)).toContain("climb");
  });
});

describe("Treehouse Bridges", () => {
  const best = (level: number) => [false, true].map((flip) => referenceDesign(level, flip)).sort((a, b) => Math.max(...testBridge(level, a).worst) - Math.max(...testBridge(level, b).worst))[0]!;

  /** Moves the keyboard cursor peg by peg and ties each stick with two Space presses, then tests. */
  const builder = (level: number, sticks: readonly (readonly [number, number])[]) => {
    const pegs = pegsOf(level);
    const targets = sticks.flatMap(([a, b]) => [a, b]);
    return (_t: number, state: BridgeState): ArcadePlanStep => {
      if (state.phase !== "building") return {};
      const tied = state.sticks.length * 2 + (state.picked === null ? 0 : 1);
      const goal = targets[tied];
      if (goal === undefined) return { press: ["test"] };
      const here = pegs[state.cursor]!;
      const there = pegs[goal]!;
      if (there.col !== here.col) return { press: [there.col > here.col ? "right" : "left"] };
      if (there.row !== here.row) return { press: [there.row > here.row ? "up" : "down"] };
      return { press: ["pick"] };
    };
  };

  it("a triangulated bridge carries the squirrels on every site, built with the keys", () => {
    BRIDGE_SITES.forEach((site, level) => {
      const design = best(level);
      expect(design.length, site.id).toBeLessThanOrEqual(site.sticks);
      const result = runArcadeLevel(treehouseBridges, level, builder(level, design), 400);
      won(result, site.id);
    });
  });

  it("a deck alone folds, a missing deck stick leaves a hole, and the mirrored diagonals buckle for the family", () => {
    const deck = Array.from({ length: 4 }, (_, col) => [pegIndex(1, col, 0), pegIndex(1, col + 1, 0)] as [number, number]);
    expect(testBridge(1, deck).problem).toMatch(/folds/);
    expect(testBridge(1, deck.slice(1)).problem).toMatch(/hole in the deck/);
    const family = BRIDGE_SITES.findIndex((s) => s.id === "squirrel-family");
    const mirrored = testBridge(family, referenceDesign(family, true));
    expect(mirrored.ok).toBe(false);
    expect(mirrored.problem).toMatch(/buckled/);
  });

  it("taps tie sticks, refuse ones that are too long, and a tap on a stick takes it back", () => {
    let state = createBridge(0);
    const tap = (peg: number) => {
      const pegs = pegsOf(0);
      const p = pegs[peg]!;
      const scale = Math.min(200, 600 / (BRIDGE_SITES[0]!.bays * 0.5));
      const left = 480 - (BRIDGE_SITES[0]!.bays * 0.5 * scale) / 2;
      state = stepBridge(state, { ...idle, pointer: { x: left + p.x * scale, y: 330 - p.y * scale, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
      state = stepBridge(state, { ...idle, pointer: { x: left + p.x * scale, y: 330 - p.y * scale, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    };
    tap(pegIndex(0, 0, 0));
    tap(pegIndex(0, 1, 0));
    expect(state.sticks.length).toBe(1);
    tap(pegIndex(0, 0, 0));
    tap(pegIndex(0, 2, 0));
    expect(state.sticks.length).toBe(1);
    expect(state.message).toMatch(/Too far apart/);
    // Tap the middle of the first stick to remove it.
    state = stepBridge(state, { ...idle, pointer: { x: 480 - 100 + 50, y: 330, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.sticks.length).toBe(0);
  });

  it("three failed tests lose", () => {
    const result = runArcadeLevel(treehouseBridges, 0, (_t, s) => (s.phase === "building" ? { press: ["test"] } : {}), 60);
    expect(result.verdict.status).toBe("lost");
  });
});

describe("drawing the everyday games", () => {
  function fakeContext(): CanvasRenderingContext2D {
    const gradient = { addColorStop: () => undefined };
    const target: Record<string, unknown> = {};
    return new Proxy(target, {
      get: (object, key) => {
        if (key in object) return object[key as string];
        if (key === "createLinearGradient" || key === "createRadialGradient") return () => gradient;
        if (key === "measureText") return (text: string) => ({ width: text.length * 7 });
        return () => undefined;
      },
      set: (object, key, value) => {
        object[key as string] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
  }

  function playAndDraw<State>(definition: ArcadeGameDefinition<State>, presses: readonly string[]) {
    for (let level = 0; level < definition.levels.length; level += 1) {
      let state = definition.create(level);
      for (let i = 0; i < 360; i += 1) {
        const input = { ...idle, pressed: new Set(i % 15 === 0 ? [presses[(i / 15) % presses.length]!] : []) };
        state = definition.step(state, input, definition.timing.fixedTimeStepSeconds, level);
        if (i % 30 === 0) for (const reducedMotion of [false, true]) expect(() => definition.draw(fakeContext(), state, input, { time: i / 60, reducedMotion }, level)).not.toThrow();
      }
      expect(definition.describe(state, idle, level).length).toBeGreaterThan(20);
      expect(definition.science.explain(state, level).length).toBeGreaterThan(1);
    }
  }

  it("draws, describes and explains every level while playing", () => {
    playAndDraw(miniGolfPlanet, ["harder", "putt", "left"]);
    playAndDraw(eggCrashBuddies, ["seatbelt", "crash", "crumple"]);
    playAndDraw(sensorSpyRobot, ["add-forward", "add-echo-near", "run", "add-left"]);
    playAndDraw(treehouseBridges, ["pick", "right", "pick", "up", "pick", "test"]);
  });
});
