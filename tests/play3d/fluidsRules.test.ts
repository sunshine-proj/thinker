import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { findCatalogEntry } from "../../src/data/games/gameCatalog";
import { flightSimulator } from "../../src/features/games3d/flight-simulator/rules";
import { KITE_DAYS, LINE_STRENGTH, TILT_MAX, TILT_MIN, kiteFestival, settleElevation, windAt, type KiteGameState } from "../../src/features/games3d/kite-festival/rules";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { paperPlaneContest } from "../../src/features/games3d/paper-plane-contest/rules";
import { pipePuzzle } from "../../src/features/games3d/pipe-puzzle/rules";
import { pirateCargoShip } from "../../src/features/games3d/pirate-cargo-ship/rules";
import { POTIONS, RACES, RACE_TRIES, fallOf, judgeRace, potionOf, potionRacers, type PotionState } from "../../src/features/games3d/potion-racers/rules";
import { PARKS, PIPE_ORDER, TANK_MAX, TANK_MIN, TANK_STEP, TRIES, createPark, judgePark, jetOf, splashFountainPark, stepPark, tankY, winningTanks, type ParkState, type PipeChoice } from "../../src/features/games3d/splash-fountain-park/rules";
import { submarineExplorer } from "../../src/features/games3d/submarine-explorer/rules";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, type ArcadeRules } from "../../src/game-engine/arcade/arcadeTypes";
import { MIGRATIONS, retiredWorldLinks } from "../../src/game-engine/progression/migration";
import { DIAMOND_KITE, calculateKiteEquilibriumTension } from "../../src/physics/fluids";

const DEG = Math.PI / 180;
const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const GAMES = [pirateCargoShip, pipePuzzle, flightSimulator, submarineExplorer, paperPlaneContest, splashFountainPark, kiteFestival, potionRacers] as readonly ArcadeRules<unknown>[];

describe("arcade catalog for the fluid games", () => {
  it("lists the eight rebuilt games, all in 3D, with ten or more levels and a loader (Dam Engineer was converted earlier)", () => {
    const world = ARCADE_GAMES.filter((game) => game.worldId === "fluids");
    expect(world.filter((game) => game.engine === "3d").map((game) => game.id).sort()).toEqual(GAMES.map((game) => game.id).sort());
    expect(world.filter((game) => game.engine !== "3d")).toEqual([]);
    for (const game of GAMES) {
      expect(game.levels.length, game.id).toBeGreaterThanOrEqual(10);
      expect(new Set(game.levels.map((level) => level.id)).size, game.id).toBe(game.levels.length);
      expect(world.find((entry) => entry.id === game.id)!.levelCount, game.id).toBe(game.levels.length);
      expect(findCatalogEntry(game.id)?.path, game.id).toBe(`/games/${game.id}`);
      expect(GAME_3D_LOADERS[game.id], game.id).toBeDefined();
    }
  });

  it("keeps every topic taught, and carries old games' levels and addresses on", () => {
    const topics = new Set(ARCADE_GAMES.filter((game) => game.worldId === "fluids").flatMap((game) => game.topics));
    for (const topic of ["density", "pressure", "buoyancy", "fluid-dynamics"]) expect(topics, topic).toContain(topic);
    const links = new Map(retiredWorldLinks());
    expect(links.get("worlds/fluids/floating-challenge")).toBe("/games/pirate-cargo-ship");
    expect(links.get("worlds/fluids/ship-designer")).toBe("/games/pirate-cargo-ship");
    expect(links.get("worlds/fluids/ship-designer/live")).toBe("/games/pirate-cargo-ship");
    expect(links.get("worlds/fluids/water-pressure")).toBe("/games/splash-fountain-park");
    expect(links.get("worlds/fluids/honey-drop-race")).toBe("/games/potion-racers");
    expect(links.get("worlds/fluids/pipe-puzzle")).toBe("/games/pipe-puzzle");
    expect(links.get("worlds/fluids/flight-simulator")).toBe("/games/flight-simulator");
    // Ship Designer's arcade barge levels are cargo levels 11–20.
    expect(MIGRATIONS.merged["ship-designer-arcade"]?.level?.(0)).toBe(10);
    expect(pirateCargoShip.levels[10]!.id).toBe("cargo-1");
    // The ten voyages stay first, so stars already earned stay on the same levels.
    expect(pirateCargoShip.levels.slice(0, 10).some((level) => level.id.startsWith("cargo"))).toBe(false);
  });
});

describe("Splash Fountain Park", () => {
  function solutions(level: number) {
    const park = PARKS[level]!;
    const found: { tank: number; pipes: PipeChoice[] }[] = [];
    for (let tank = TANK_MIN; tank <= TANK_MAX + 1e-9; tank += TANK_STEP) {
      for (let code = 0; code < 3 ** park.nozzles.length; code += 1) {
        const pipes = park.nozzles.map((_, i) => PIPE_ORDER[Math.floor(code / 3 ** i) % 3]!);
        if (judgePark(level, tank, pipes).ok) found.push({ tank, pipes });
      }
    }
    return found;
  }

  const builder = (target: { tank: number; pipes: readonly PipeChoice[] }) => (_t: number, state: ParkState): ArcadePlanStep => {
    if (state.phase !== "editing") return {};
    if (state.tank < target.tank - 1e-9) return { press: ["raise"] };
    if (state.tank > target.tank + 1e-9) return { press: ["lower"] };
    if (state.pipes[state.selected] !== target.pipes[state.selected]) return { press: ["cycle"] };
    if (state.pipes.some((pipe, i) => pipe !== target.pipes[i])) return { press: ["next"] };
    return { press: ["open"] };
  };

  it("every park can be won, and none is won as it starts", () => {
    PARKS.forEach((park, level) => {
      const found = solutions(level);
      expect(found.length, park.id).toBeGreaterThan(0);
      expect(judgePark(level, park.startTank, park.startPipes).ok, park.id).toBe(false);
      const result = runArcadeLevel(splashFountainPark, level, builder(found[0]!), 60);
      won(result, park.id);
      expect(result.stars).toBe(2);
    });
  });

  it("the uphill park has exactly one answer: tank at 5 m, narrow pipe on the bell", () => {
    const level = PARKS.findIndex((park) => park.id === "uphill-splash");
    expect(solutions(level)).toEqual([{ tank: 5, pipes: ["wide", "narrow"] }]);
    expect(winningTanks(level)).toEqual([5]);
  });

  it("a perfect jet reaches the tank's level wherever the nozzle stands", () => {
    const valley = jetOf({ x: 9, base: 0, aim: "up" }, "wide", 8)!;
    const hill = jetOf({ x: 19, base: 4, aim: "up" }, "wide", 8)!;
    expect(valley.top).toBeCloseTo(8, 9);
    expect(hill.top).toBeCloseTo(8, 9);
    expect(hill.speed).toBeLessThan(valley.speed);
    expect(jetOf({ x: 19, base: 4, aim: "up" }, "narrow", 8)!.top).toBeCloseTo(6, 9);
    expect(jetOf({ x: 19, base: 9, aim: "up" }, "wide", 8)!.speed).toBe(0);
  });

  it("explains each way to fail: low bell, soaked nest, soaked picnic, no water above the tank, capped", () => {
    expect(judgePark(0, 3, ["wide"]).problem).toMatch(/stopped at 3\.0 m/);
    expect(judgePark(0, 3, ["cap"]).problem).toMatch(/capped/);
    expect(judgePark(1, 8, ["wide"]).problem).toMatch(/nest/);
    const picnic = PARKS.findIndex((park) => park.id === "splash-zone");
    // Tank 5.5 m: the 45° jet lands 11 m from the spout, on the picnic and past Sam.
    expect(judgePark(picnic, 5.5, ["wide"]).met).toEqual([false, false]);
    expect(judgePark(picnic, 5.5, ["wide"]).problem).toMatch(/past Sam/);
    expect(judgePark(picnic, 3, ["wide"]).ok).toBe(true);
    const terrace = PARKS.findIndex((park) => park.id === "high-terrace");
    expect(judgePark(terrace, 6, ["cap", "wide"]).problem).toMatch(/higher than the tank/);
  });

  it("three wrong tries close the park; dragging the tank snaps to quarter metres", () => {
    const result = runArcadeLevel(splashFountainPark, 0, (_t, state) => (state.phase === "editing" ? { press: ["open"] } : {}), 30);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.tries).toBe(TRIES);
    let state = createPark(0);
    state = stepPark(state, { ...idle, pointer: { x: 75, y: tankY(2), down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepPark(state, { ...idle, pointer: { x: 75, y: tankY(6.1), down: true } }, 1 / 60, 0);
    expect(state.tank).toBe(6);
  });
});

describe("Kite Festival", () => {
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

  it("a careful pilot catches every ribbon on every day without a stall", () => {
    KITE_DAYS.forEach((day, level) => {
      const result = runArcadeLevel(kiteFestival, level, pilot(level), day.seconds + 1);
      won(result, day.id);
      expect(result.state.stalls, day.id).toBe(0);
      expect(result.state.maxTension).toBeLessThan(LINE_STRENGTH);
      expect(result.stars).toBe(2);
    });
  });

  it("doing nothing catches no ribbon, and the festival ends", () => {
    for (const level of [0, 4]) {
      const result = runArcadeLevel(kiteFestival, level, () => ({}), KITE_DAYS[level]!.seconds + 1);
      expect(result.verdict.status).toBe("lost");
      expect(result.state.ribbon).toBe(0);
      expect(result.verdict.message).toMatch(/festival is over/);
    }
  });

  it("tilting all the way stalls the kite in light wind and snaps the line in a gust", () => {
    const steep = (_t: number, state: KiteGameState) => (state.tilt < TILT_MAX ? { press: ["more-angle"] } : {});
    const gentle = runArcadeLevel(kiteFestival, KITE_DAYS.findIndex((day) => day.id === "gentle-breeze"), steep, 60);
    expect(gentle.verdict.status).toBe("lost");
    expect(gentle.state.ended).toBe("crash");
    expect(gentle.state.stalls).toBeGreaterThan(0);
    expect(gentle.verdict.message).toMatch(/stalled/);
    const storm = runArcadeLevel(kiteFestival, KITE_DAYS.findIndex((day) => day.id === "storm-front"), steep, 60);
    expect(storm.state.ended).toBe("snap");
    expect(storm.verdict.message).toMatch(/Snap!/);
  });

  it("flattening the kite too much brings it down without a stall", () => {
    const flat = runArcadeLevel(kiteFestival, 0, (_t, state) => (state.tilt > TILT_MIN ? { press: ["less-angle"] } : {}), 60);
    expect(flat.state.ended).toBe("crash");
    expect(flat.state.stalled).toBe(false);
    expect(flat.verdict.message).toMatch(/too flat/);
  });

  it("the guess is where the kite settles from its starting tilt", () => {
    const state = kiteFestival.create(0);
    // The helper lets go above the settling point, so the guess isn't just where the kite is.
    expect(state.kite.elevation).toBeGreaterThan(settleElevation(KITE_DAYS[0]!.startTilt, 6)! + 10 * DEG);
    const answer = kiteFestival.guess!.answer(state, 0);
    let settled = state;
    for (let i = 0; i < 60 * 15; i += 1) settled = kiteFestival.step(settled, idle, 1 / 60, 0);
    const spot = { x: 110 + 360 * Math.cos(settled.kite.elevation), y: 470 - 360 * Math.sin(settled.kite.elevation) };
    expect(Math.hypot(spot.x - answer.x, spot.y - answer.y)).toBeLessThan(10);
  });
});

describe("Potion Racers", () => {
  function solutions(level: number) {
    const race = RACES[level]!;
    const found: string[][] = [];
    const k = race.potions.length;
    for (let code = 0; code < k ** race.marbles.length; code += 1) {
      const pours = race.marbles.map((_, i) => race.potions[Math.floor(code / k ** i) % k]!);
      if (judgeRace(level, pours).ok) found.push(pours);
    }
    return found;
  }
  const pourer = (target: readonly string[]) => (_t: number, state: PotionState): ArcadePlanStep => {
    if (state.phase !== "pouring") return {};
    if (state.pours[state.selected] !== target[state.selected]) return { press: ["cycle"] };
    if (state.pours.some((pour, i) => pour !== target[i])) return { press: ["next"] };
    return { press: ["drop"] };
  };

  it("every race can be won, the starting potions never win, and pouring then dropping wins", () => {
    RACES.forEach((race, level) => {
      const found = solutions(level);
      expect(found.length, race.id).toBeGreaterThan(0);
      expect(judgeRace(level, race.start).ok, race.id).toBe(false);
      const result = runArcadeLevel(potionRacers, level, pourer(found[0]!), 60);
      won(result, race.id);
      expect(result.stars).toBe(2);
    });
    // The first two races and the hourglass have exactly one answer.
    expect(solutions(0)).toEqual([["moon", "bee"]]);
    expect(solutions(1)).toEqual([["moon", "dragon", "bee"]]);
    expect(solutions(RACES.findIndex((race) => race.id === "hourglass"))).toEqual([["slime"]]);
  });

  it("stays honest: Stokes' law holds (Re < 1) for every marble in every potion it can meet", () => {
    for (const race of RACES) {
      for (const marble of race.marbles) {
        for (const id of race.potions) expect(fallOf(marble, potionOf(id)).reynolds, `${race.id} ${marble.name} ${id}`).toBeLessThan(1);
      }
    }
    expect(Object.keys(POTIONS).length).toBe(5);
  });

  it("thicker is slower, bigger and denser are faster, and lighter-than-potion floats", () => {
    const [, , , floaters] = RACES;
    const puff = floaters!.marbles[0]!;
    const clink = floaters!.marbles[1]!;
    expect(fallOf(clink, potionOf("bee")).arrival).toBeGreaterThan(fallOf(clink, potionOf("moon")).arrival);
    expect(fallOf(puff, potionOf("dragon")).arrival).toBe(Number.POSITIVE_INFINITY);
    const level = RACES.indexOf(floaters!);
    expect(judgeRace(level, ["dragon", "moon"]).message).toMatch(/Puff floated/);
    const big = RACES[2]!.marbles[1]!;
    const small = RACES[2]!.marbles[0]!;
    // Twice the radius: four times the speed in the same potion.
    expect(fallOf(big, potionOf("moon")).terminalSpeed / fallOf(small, potionOf("moon")).terminalSpeed).toBeCloseTo(4, 9);
  });

  it("three lost races end the level", () => {
    const result = runArcadeLevel(potionRacers, 0, (_t, state) => (state.phase === "pouring" ? { press: ["drop"] } : {}), 120);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.tries).toBe(RACE_TRIES);
    expect(result.verdict.message).toMatch(/Out of races/);
  });

  it("tapping a tube pours the next potion into it", () => {
    let state = potionRacers.create(0);
    const before = state.pours[1];
    state = potionRacers.step(state, { ...idle, pointer: { x: 525, y: 300, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(state.selected).toBe(1);
    expect(state.pours[1]).not.toBe(before);
  });
});
