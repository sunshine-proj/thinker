import { describe, expect, it } from "vitest";
import { ARCADE_GAMES, isLiveArcadeGame } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeGameDefinition } from "../../src/game-engine/arcade/arcadeTypes";
import { ATMOSPHERIC_PRESSURE } from "../../src/physics/core";
import { DIAMOND_KITE, calculateKiteEquilibriumTension } from "../../src/physics/fluids";
import {
  FILL_MAX,
  FILL_STEP,
  ROCKET_FIELDS,
  VALVE_GAUGE,
  bestFill,
  createRocketField,
  launchOutcome,
  pressureFor,
  stepRocketField,
  toStage as rocketStage,
  waterRocketClub,
  type RocketState,
} from "../../src/features/arcade-games/waterRocketClub";
import {
  PARKS,
  PIPE_ORDER,
  TANK_MAX,
  TANK_MIN,
  TANK_STEP,
  TRIES,
  createPark,
  judgePark,
  jetOf,
  splashFountainPark,
  stepPark,
  tankY,
  winningTanks,
  type ParkState,
  type PipeChoice,
} from "../../src/features/arcade-games/splashFountainPark";
import { KITE_DAYS, LINE_STRENGTH, TILT_MAX, TILT_MIN, kiteFestival, settleElevation, windAt, type KiteGameState } from "../../src/features/arcade-games/kiteFestival";
import { POTIONS, RACES, RACE_TRIES, fallOf, judgeRace, potionOf, potionRacers, type PotionState } from "../../src/features/arcade-games/potionRacers";

const DEG = Math.PI / 180;
const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const press = (...ids: string[]) => ({ ...idle, pressed: new Set(ids) });

const FLUID_GAMES = [waterRocketClub, splashFountainPark, kiteFestival, potionRacers] as const;

describe("arcade catalog for the fluid games", () => {
  it("lists the four fluid games with the right level counts and topics", () => {
    const entries = ARCADE_GAMES.filter((game) => game.worldId === "fluids" && !isLiveArcadeGame(game.id));
    expect(entries.map((game) => game.id).sort()).toEqual(["kite-festival", "potion-racers", "splash-fountain-park", "water-rocket-club"]);
    for (const definition of FLUID_GAMES) {
      const entry = entries.find((game) => game.id === definition.id);
      expect(entry?.levelCount, definition.id).toBe(definition.levels.length);
      expect(definition.worldId).toBe("fluids");
      expect(definition.levels.length).toBeGreaterThanOrEqual(8);
    }
    expect(entries.find((game) => game.id === "kite-festival")?.topics).toEqual(["aerodynamics", "bernoulli"]);
  });
});

describe("Water Rocket Club", () => {
  /** A winning setting for a pad, searched in the order a sensible player would try. */
  function winningSetting(level: number, pad: number) {
    const field = ROCKET_FIELDS[level]!;
    const fills = [0.35, 0.3, 0.4, 0.25, 0.45, 0.2, 0.5, 0.15, 0.55, 0.6, 0.1, 0.65, 0.05];
    for (const angle of [45, 40, 50, 55, 35, 60, 65, 70, 75, 80, 30, 25, 20]) {
      for (const fill of fills) {
        for (let strokes = field.maxStrokes; strokes >= 1; strokes -= 1) {
          if (launchOutcome(level, fill, strokes, angle).pad === pad) return { fill, strokes, angle };
        }
      }
    }
    return null;
  }

  /** Presses keys until the rocket is set to each setting in turn, launching each time. */
  const driver = (settings: readonly { fill: number; strokes: number; angle: number }[]) => (_t: number, state: RocketState): ArcadePlanStep => {
    const want = settings[state.launched];
    if (!want || state.phase !== "ready") return {};
    if (state.fill < want.fill - 1e-9) return { press: ["more-water"] };
    if (state.fill > want.fill + 1e-9) return { press: ["less-water"] };
    if (state.strokes < want.strokes) return { press: ["pump-once"] };
    if (state.angle < want.angle) return { press: ["steeper"] };
    if (state.angle > want.angle) return { press: ["flatter"] };
    return { press: ["launch"] };
  };

  it("every level can be won, one rocket per pad, with keys only", () => {
    ROCKET_FIELDS.forEach((field, level) => {
      const settings = field.pads.map((_, pad) => winningSetting(level, pad));
      expect(settings.every(Boolean), field.id).toBe(true);
      const result = runArcadeLevel(waterRocketClub, level, driver(settings as { fill: number; strokes: number; angle: number }[]), 60);
      won(result, field.id);
      expect(result.state.launched).toBe(field.pads.length);
      expect(result.stars).toBe(2);
    });
  });

  it("the best fill is about a third, and the nearly full bottle on 'Too much water?' can't reach the pad", () => {
    const level = ROCKET_FIELDS.findIndex((field) => field.id === "too-much-water");
    expect(bestFill(level)).toBeGreaterThanOrEqual(0.3);
    expect(bestFill(level)).toBeLessThanOrEqual(0.45);
    const start = ROCKET_FIELDS[level]!.startFill;
    for (let strokes = 1; strokes <= ROCKET_FIELDS[level]!.maxStrokes; strokes += 1) {
      for (let angle = 20; angle <= 80; angle += 5) expect(launchOutcome(level, start, strokes, angle).pad).toBe(-1);
    }
    // With only six strokes, more water means less air to fill, so the best fill rises.
    expect(bestFill(ROCKET_FIELDS.findIndex((field) => field.id === "tired-arms"))).toBeGreaterThan(bestFill(level));
  });

  it("the safety valve caps the pressure, and the pump limit holds", () => {
    expect(pressureFor(0.35, 16)).toBe(ATMOSPHERIC_PRESSURE + VALVE_GAUGE);
    expect(pressureFor(0.35, 3)).toBeLessThan(ATMOSPHERIC_PRESSURE + VALVE_GAUGE);
    let state = createRocketField(5);
    for (let i = 0; i < 10; i += 1) state = stepRocketField(state, press("pump-once"), 1 / 60, 5);
    expect(state.strokes).toBe(ROCKET_FIELDS[5]!.maxStrokes);
    expect(state.message).toMatch(/tired/);
  });

  it("changing the water lets the air out; launching needs water and air", () => {
    let state = stepRocketField(createRocketField(0), press("pump-once"), 1 / 60, 0);
    expect(state.strokes).toBe(1);
    state = stepRocketField(state, press("more-water"), 1 / 60, 0);
    expect(state.strokes).toBe(0);
    state = stepRocketField(state, press("launch"), 1 / 60, 0);
    expect(state.phase).toBe("ready");
    expect(state.launched).toBe(0);
    expect(state.message).toMatch(/Pump first/);
    for (let i = 0; i < 20; i += 1) state = stepRocketField(state, press("less-water"), 1 / 60, 0);
    expect(state.fill).toBe(0);
    state = stepRocketField(state, press("pump-once"), 1 / 60, 0);
    state = stepRocketField(state, press("launch"), 1 / 60, 0);
    expect(state.launched).toBe(0);
    expect(state.message).toMatch(/No water/);
  });

  it("hold the pump to pump, drag the bottle to fill, and swipe from the launcher to aim and launch", () => {
    let state = createRocketField(0);
    for (let i = 0; i < 60; i += 1) state = stepRocketField(state, { ...idle, held: new Set(["pump"]) }, 1 / 60, 0);
    expect(state.strokes).toBeGreaterThanOrEqual(4);
    const launcher = rocketStage(0, 0);
    const toward = { x: launcher.x + 100 * Math.cos(60 * DEG), y: launcher.y - 100 * Math.sin(60 * DEG) };
    state = stepRocketField(state, { ...idle, pointer: { ...launcher, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    state = stepRocketField(state, { ...idle, pointer: { ...toward, down: true } }, 1 / 60, 0);
    expect(state.angle).toBe(60);
    state = stepRocketField(state, { ...idle, pointer: { ...toward, down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, 0);
    expect(state.phase).toBe("flying");
    expect(state.launched).toBe(1);
    // Dragging the big bottle sets the water level (5 % steps).
    let fresh = createRocketField(0);
    fresh = stepRocketField(fresh, { ...idle, pointer: { x: 70, y: 155, down: true }, pressed: new Set([POINTER_DOWN]) }, 1 / 60, 0);
    expect(Math.round(fresh.fill / FILL_STEP) * FILL_STEP).toBeCloseTo(fresh.fill, 9);
    expect(fresh.fill).toBeGreaterThan(0.4);
    expect(fresh.fill).toBeLessThanOrEqual(FILL_MAX);
  });

  it("can hit a tree and can run out of rockets", () => {
    const oak = ROCKET_FIELDS.findIndex((field) => field.id === "over-the-oak");
    expect(launchOutcome(oak, 0.35, 16, 30).tree).toBe(true);
    const flat = { fill: 0.35, strokes: 16, angle: 30 };
    const result = runArcadeLevel(waterRocketClub, oak, driver([flat, flat, flat]), 60);
    expect(result.verdict.status).toBe("lost");
    expect(result.verdict.message).toMatch(/Out of rockets.*tree/);
  });

  it("a good guess on the bottle earns the third star", () => {
    const setting = winningSetting(0, 0)!;
    const answer = waterRocketClub.guess!.answer(createRocketField(0), 0);
    const result = runArcadeLevel(waterRocketClub, 0, driver([setting]), 60, answer);
    expect(result.stars).toBe(3);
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

describe("drawing the fluid games", () => {
  /** A canvas context that accepts every call, so the drawing code runs in jsdom. */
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
      for (let i = 0; i < 240; i += 1) {
        const pressed = new Set(i % 30 === 0 ? [presses[(i / 30) % presses.length]!] : []);
        const input = { ...idle, pressed };
        state = definition.step(state, input, definition.timing.fixedTimeStepSeconds, level);
        if (i % 20 === 0) {
          for (const reducedMotion of [false, true]) expect(() => definition.draw(fakeContext(), state, input, { time: i / 60, reducedMotion }, level)).not.toThrow();
        }
      }
      expect(definition.describe(state, idle, level).length).toBeGreaterThan(20);
      expect(definition.science.explain(state, level).length).toBeGreaterThan(0);
      expect(definition.verdict(state, level).message.length).toBeGreaterThan(5);
    }
  }

  it("draws, describes and explains every level while playing", () => {
    playAndDraw(waterRocketClub, ["pump-once", "pump-once", "launch", "more-water"]);
    playAndDraw(splashFountainPark, ["raise", "cycle", "open", "next"]);
    playAndDraw(kiteFestival, ["more-angle", "less-angle"]);
    playAndDraw(potionRacers, ["cycle", "drop", "next"]);
  });
});
