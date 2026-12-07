import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN } from "../../src/game-engine/play3d/arcadeTypes";
import { BATCHES, GOLDEN_HIGH, popcornParty, type PopcornState } from "../../src/features/games3d/popcorn-party/rules";
import { DAYS, EMPTY_PLACEMENT, PALACE, costOf, cycleSlot, icePalaceKeeper, palaceHeat, type PalaceState, type Slot } from "../../src/features/games3d/ice-palace-keeper/rules";
import { BAND, DIAL, NIGHTS as CABIN_NIGHTS, createCabin, heatLoss, nightOf, stepCabin } from "../../src/features/games3d/ice-palace-keeper/nights";
import { ROUNDS, leftCount, moleculeMoshPit, mixing, sideCounts, sideKT, sortedColours, type MoshState } from "../../src/features/games3d/molecule-mosh-pit/rules";
import { BOX, INSULATORS, JOURNEYS, SOFT_CELSIUS, TILES, createRescue, iceCreamRescue, iceCreamTemperature, stepRescue, type IceCreamState } from "../../src/features/games3d/ice-cream-rescue/rules";
import { DRINKS, judgeDrink, mixDrink } from "../../src/features/games3d/ice-cream-rescue/drinks";
import { CEILING, COURSES, MAX_ENVELOPE_KELVIN, createBalloonRace, hotAirBalloonRace, stepRace, type BalloonRaceState } from "../../src/features/games3d/hot-air-balloon-race/rules";
import { NIGHTS, createIgloo, handles, iglooFacts, iglooTemperature, penguinIgloo, stepIgloo, type IglooDesign, type IglooState } from "../../src/features/games3d/penguin-igloo/rules";
import { MEALS, SUN_ELEVATION, WRAPS, runCooker, type Cooker } from "../../src/features/games3d/penguin-igloo/cooker";
import { BEAKER, CASES, MATERIALS, dunkReading, materialDetective, type DetectiveState } from "../../src/features/games3d/material-detective/rules";
import { celsiusToKelvin } from "../../src/physics/core";
import { calculateFloatTemperature } from "../../src/physics/fluids";
import { calculateKTForHeight, solveIceWaterMixture } from "../../src/physics/thermodynamics";

const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const lost = (result: { verdict: { status: string; message: string } }, label = "") => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("lost");
const touch = (x: number, y: number, first = true) => ({ ...idle, pointer: { x, y, down: true }, pressed: new Set(first ? [POINTER_DOWN] : []) });
const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");

describe("Popcorn Party", () => {
  /** Hold the pan near 225 °C and shake every two seconds once it is hot. */
  const cook = (target = 225, shakeEvery = 2) => {
    let lastShake = 0;
    return (time: number, state: PopcornState) => {
      const held = state.pan < target - 10 ? ["hotter"] : state.pan > target + 5 ? ["cooler"] : [];
      if (time - lastShake > shakeEvery && state.pan > 150) {
        lastShake = time;
        return { held, press: ["shake"] };
      }
      return { held };
    };
  };

  it("every batch is popped with no burnt kernels by keeping the pan in the golden zone and shaking", () => {
    BATCHES.forEach((batch, level) => {
      const result = runArcadeLevel(popcornParty, level, cook(225, batch.id === "tiny-bottom" ? 3 : 2), batch.timeLimit + 1);
      won(result, batch.id);
      expect(result.state.burnt).toBe(0);
      expect(result.state.hottest).toBeLessThan(GOLDEN_HIGH);
      expect(result.stars).toBe(3);
    });
  });

  it("a flame left on full scorches kernels in a light pan", () => {
    for (const id of ["shake-it", "hungry-bears", "thin-steel"]) {
      const level = BATCHES.findIndex((batch) => batch.id === id);
      const result = runArcadeLevel(popcornParty, level, (time) => ({ held: ["hotter"], press: Math.floor(time * 60) % 120 === 0 ? ["shake"] : [] }), BATCHES[level]!.timeLimit + 1);
      expect(result.verdict.status, id).toBe("lost");
      expect(result.state.burnt).toBeGreaterThan(0);
    }
  });

  it("without shaking, the kernels on top never reach the hot metal", () => {
    BATCHES.forEach((batch, level) => {
      if (batch.kernels <= batch.bottomSlots) return;
      const result = runArcadeLevel(popcornParty, level, cook(225, Infinity), batch.timeLimit + 1);
      expect(result.verdict.status, batch.id).toBe("lost");
      expect(result.state.popped).toBe(batch.bottomSlots);
    });
  });

  it("a low flame never gets the kernels to popping temperature", () => {
    const result = runArcadeLevel(popcornParty, 1, cook(160), BATCHES[1]!.timeLimit + 1);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.popped).toBe(0);
  });

  it("a heavy cast-iron pan heats more slowly than the light aluminium one on the same flame", () => {
    const warmUp = (level: number) => runArcadeLevel(popcornParty, level, () => ({ held: ["hotter"] }), 10).state.pan;
    const castIron = BATCHES.findIndex((batch) => batch.pan === "castIron");
    expect(warmUp(castIron)).toBeLessThan(warmUp(1) - 40);
  });
});

describe("Ice Palace Keeper", () => {
  const PRESSES: Readonly<Record<string, number>> = { parasol: 1, foil: 2, "snow-wall": 1, fan: 2, straw: 1 };
  type Plan = Partial<Record<Slot, string>>;
  /** Place defences with key presses, start the day, and optionally change them at noon. */
  function keeper(morning: Plan, afternoon?: Plan) {
    const presses = (plan: Plan) => Object.entries(plan).flatMap(([slot, defence]) => Array.from({ length: PRESSES[defence] ?? 0 }, () => slot));
    const setup = presses(morning);
    let step = 0;
    let noonQueue: string[] | null = null;
    return (_time: number, state: PalaceState) => {
      if (step < setup.length) return { press: [setup[step++]!] };
      if (step === setup.length) {
        step += 1;
        return { press: ["start"] };
      }
      if (afternoon && state.day >= 0.5 && noonQueue === null) {
        // Clear the morning slots that change, then place the afternoon ones.
        const clear = Object.keys(morning).filter((slot) => !(slot in afternoon)).flatMap((slot) => Array.from({ length: 3 - (PRESSES[morning[slot as Slot]!] ?? 0) }, () => slot));
        noonQueue = [...clear, ...presses(Object.fromEntries(Object.entries(afternoon).filter(([slot]) => !(slot in morning))))];
      }
      const next = noonQueue?.shift();
      return next ? { press: [next] } : {};
    };
  }
  const SOLUTIONS: Record<string, { morning: Plan; afternoon?: Plan }> = {
    "sunny-morning": { morning: { roof: "foil" } },
    breezy: { morning: { west: "snow-wall" } },
    "hot-spring": { morning: { floor: "straw" } },
    "sun-and-wind": { morning: { roof: "foil", east: "snow-wall" } },
    "wind-change": { morning: { west: "snow-wall" }, afternoon: { east: "snow-wall" } },
    "ice-cave": { morning: { roof: "foil", east: "fan" } },
    heatwave: { morning: { roof: "foil", west: "snow-wall", floor: "straw" } },
    "grand-ball": { morning: { roof: "foil", west: "fan" } },
  };

  it("every day is won at par by blocking the biggest heat routes", () => {
    DAYS.forEach((day, level) => {
      const solution = SOLUTIONS[day.id]!;
      const result = runArcadeLevel(icePalaceKeeper, level, keeper(solution.morning, solution.afternoon), 60);
      won(result, day.id);
      expect(result.state.peakCost, day.id).toBe(day.par);
      expect(result.stars).toBe(3);
    });
  });

  it("with no defences every day melts the palace below its target", () => {
    DAYS.forEach((day, level) => {
      expect(runArcadeLevel(icePalaceKeeper, level, keeper({}), 60).verdict.status, day.id).toBe("lost");
    });
  });

  it("defences on the wrong route or the wrong side don't help", () => {
    const level = (id: string) => DAYS.findIndex((day) => day.id === id);
    // A snow wall on the lee side does nothing against a west wind.
    expect(runArcadeLevel(icePalaceKeeper, level("breezy"), keeper({ east: "snow-wall" }), 60).verdict.status).toBe("lost");
    // A fan on the warm side blows warm air harder: worse than nothing.
    const cave = level("ice-cave");
    const warmFan = palaceHeat(cave, { ...EMPTY_PLACEMENT, west: "fan" }, 0.5).air;
    const caveFan = palaceHeat(cave, { ...EMPTY_PLACEMENT, east: "fan" }, 0.5).air;
    expect(warmFan).toBeGreaterThan(palaceHeat(cave, EMPTY_PLACEMENT, 0.5).air);
    expect(caveFan).toBeLessThan(palaceHeat(cave, EMPTY_PLACEMENT, 0.5).air);
    // Keeping one wall on the west all day fails when the wind turns.
    expect(runArcadeLevel(icePalaceKeeper, level("wind-change"), keeper({ west: "snow-wall" }), 60).verdict.status).toBe("lost");
  });

  it("slots cycle through their defences within the budget; melting follows Q = m L", () => {
    let placed = cycleSlot(0, EMPTY_PLACEMENT, "roof");
    expect(placed.roof).toBe("parasol");
    placed = cycleSlot(0, placed, "roof");
    expect(placed.roof).toBe("foil");
    expect(cycleSlot(0, placed, "roof").roof).toBeNull();
    expect(costOf({ roof: "parasol", west: "snow-wall", east: null, floor: "straw" })).toBe(5);
    // Budget 4 on day 1: a fan (3) after a parasol (2) is skipped.
    const withParasol = cycleSlot(0, EMPTY_PLACEMENT, "roof");
    expect(cycleSlot(0, cycleSlot(0, withParasol, "west"), "west").west).toBeNull();
    const result = runArcadeLevel(icePalaceKeeper, 0, keeper({ roof: "foil" }), 60);
    const melted = result.state.melted.sun + result.state.melted.air + result.state.melted.ground;
    expect(melted).toBeCloseTo(PALACE.massKilograms - result.state.ice, 6);
  });
});

describe("Molecule Mosh Pit", () => {
  /** Set the heater a little under the ideal-gas temperature for a point inside the shelf band. */
  const heater = (level: number) => {
    const round = ROUNDS[level]!;
    const target = 0.85 * calculateKTForHeight(round.molecules, round.shelf + 0.4 * (round.ceiling - round.shelf), round.cake, 2);
    return (_time: number, state: MoshState) => ({ held: state.floorKT < target - 0.1 ? ["hotter"] : state.floorKT > target + 0.1 ? ["cooler"] : [] });
  };
  const near = (m: { x: number; y: number; vx: number }) => Math.abs(m.x - 4) < 0.35 && m.y > 1.8 && m.y < 3.7 && (m.x - 4) * m.vx < 0;
  /** Maxwell's demon: open the door only when every critter about to go through is one we want. */
  const demon = (wanted: (m: MoshState["molecules"][number], state: MoshState) => boolean) => (_time: number, state: MoshState) => {
    const approaching = state.molecules.filter(near);
    const open = approaching.some((m) => wanted(m, state)) && !approaching.some((m) => !wanted(m, state));
    return { held: open ? ["door"] : [] };
  };

  it("every cake round is delivered without a squish by setting a moderate heat", () => {
    ROUNDS.forEach((round, level) => {
      if (round.mode !== "lift") return;
      const result = runArcadeLevel(moleculeMoshPit, level, heater(level), round.timeLimit + 1);
      won(result, round.id);
      expect(result.state.squashes).toBe(0);
      expect(result.stars).toBe(3);
    });
  });

  it("room temperature never lifts a cake to the shelf, and full heat squishes the gentle delivery", () => {
    ROUNDS.forEach((round, level) => {
      if (round.mode !== "lift") return;
      expect(runArcadeLevel(moleculeMoshPit, level, () => ({}), round.timeLimit + 1).verdict.status, round.id).toBe("lost");
    });
    const gentle = ROUNDS.findIndex((round) => round.id === "gentle-delivery");
    expect(runArcadeLevel(moleculeMoshPit, gentle, () => ({ held: ["hotter"] }), 70).state.squashes).toBeGreaterThan(0);
  });

  it("more critters push harder: the crowded box needs less heat per critter than the heavy cake alone", () => {
    const heavy = ROUNDS.find((round) => round.id === "heavy-cake")!;
    const crowded = ROUNDS.find((round) => round.id === "crowded-box")!;
    expect(crowded.cake).toBe(heavy.cake);
    expect(calculateKTForHeight(crowded.molecules, heavy.shelf, crowded.cake, 2)).toBeLessThan(calculateKTForHeight(heavy.molecules, heavy.shelf, heavy.cake, 2));
  });

  it("opening the door mixes the colours, and they don't unmix", () => {
    const level = ROUNDS.findIndex((round) => round.mode === "mix");
    const result = runArcadeLevel(moleculeMoshPit, level, () => ({ held: ["door"] }), 61);
    won(result, "open-the-door");
    expect(mixing(result.state.molecules)).toBeGreaterThanOrEqual(0.9);
    // Keep watching with the door open: it stays mixed.
    let lowest = 1;
    runArcadeLevel({ ...moleculeMoshPit, verdict: () => ({ status: "playing", message: "" }) }, level, (_time, state) => {
      lowest = _time > 20 ? Math.min(lowest, mixing(state.molecules)) : lowest;
      return { held: ["door"] };
    }, 60);
    expect(lowest).toBeGreaterThan(0.6);
    // A closed door keeps them sorted.
    expect(runArcadeLevel(moleculeMoshPit, level, () => ({}), 61).verdict.status).toBe("lost");
  });

  it("the colour demon sorts critters by opening the door only for the right ones; an always-open door can't", () => {
    const level = ROUNDS.findIndex((round) => round.mode === "sort-colours");
    const result = runArcadeLevel(moleculeMoshPit, level, demon((m) => (m.x > 4 && m.kind === 0) || (m.x < 4 && m.kind === 1)), 151);
    won(result, "colour-demon");
    expect(sortedColours(result.state.molecules)).toBeGreaterThanOrEqual(10);
    expect(runArcadeLevel(moleculeMoshPit, level, () => ({ held: ["door"] }), 151).verdict.status).toBe("lost");
  });

  it("the speed demon makes one side hot and the other cold without adding any energy", () => {
    const level = ROUNDS.findIndex((round) => round.mode === "sort-speeds");
    const median = (state: MoshState) => {
      const kt = sideKT(state.molecules);
      return Math.sqrt(kt.left + kt.right);
    };
    const result = runArcadeLevel(moleculeMoshPit, level, demon((m, state) => (Math.hypot(m.vx, m.vy) > median(state) ? m.x < 4 : m.x > 4)), 151);
    won(result, "speed-demon");
    const kt = sideKT(result.state.molecules);
    const counts = sideCounts(result.state.molecules);
    // Energy is conserved: the average over both sides is still room temperature.
    const total = kt.left * counts.left[0] + kt.right * counts.right[0];
    expect(total / result.state.molecules.length).toBeCloseTo(2, 6);
    expect(runArcadeLevel(moleculeMoshPit, level, (time) => ({ held: Math.floor(time) % 2 ? ["door"] : [] }), 151).verdict.status).toBe("lost");
  });
});

describe("the nights at the keeper's cabin", () => {
  /** A thermostat that turns the dial toward what the walls lose, plus a correction. */
  const thermostat = (level: number) => (_t: number, state: PalaceState) => {
    const cabin = state.cabin!;
    if (!cabin.running) return { press: ["start"] };
    const night = nightOf(level - DAYS.length);
    const want = Math.max(0, Math.min(5000, night.conductance(cabin.seconds) * (21 - night.outside(cabin.seconds + 600)) + 4000 * (21 - cabin.temperature)));
    return { held: cabin.heaterWatts < want - 50 ? ["warmer"] : cabin.heaterWatts > want + 50 ? ["colder"] : [] };
  };

  it("every night is kept comfortable with the heater keys", () => {
    expect(icePalaceKeeper.levels).toHaveLength(DAYS.length + CABIN_NIGHTS.length);
    CABIN_NIGHTS.forEach((night, index) => {
      won(runArcadeLevel(icePalaceKeeper, DAYS.length + index, thermostat(DAYS.length + index), 90), night.title);
    });
  });

  it("is lost when the heater is left alone, and the dial follows a drag", () => {
    lost(runArcadeLevel(icePalaceKeeper, DAYS.length + 3, (_t, s) => ({ press: s.cabin!.running ? [] : ["start"] }), 90));
    const dragged = stepCabin(createCabin(), touch(DIAL.x, DIAL.bottom - DIAL.height / 2), 1 / 30, 0);
    expect(dragged.heaterWatts).toBeCloseTo(2500, 6);
    expect(heatLoss(dragged, 0)).toBeCloseTo(100 * (dragged.temperature - nightOf(0).outside(0)), 9);
    expect(BAND.low).toBeLessThan(BAND.high);
  });
});

describe("the rare and likely splits", () => {
  const catching = (wanted: number) => (_t: number, s: MoshState) => ({ held: s.doorOpenings > 0 && leftCount(s.molecules) === wanted ? [] : ["door"] });

  it("five critters can all be caught on one side, and twenty can be shared ten and ten", () => {
    for (const id of ["everyone-left", "fair-shares"]) {
      const level = ROUNDS.findIndex((round) => round.id === id);
      const round = ROUNDS[level]!;
      const wanted = round.mode === "gather" ? round.molecules : round.molecules / 2;
      const result = runArcadeLevel(moleculeMoshPit, level, catching(wanted), round.timeLimit + 1);
      won(result, id);
      expect(leftCount(result.state.molecules)).toBe(wanted);
      lost(runArcadeLevel(moleculeMoshPit, level, () => ({}), round.timeLimit + 1), id);
    }
  });
});

describe("Ice Cream Rescue", () => {
  const press = (state: IceCreamState, target: number, coarse: number) => (Math.abs(target - state.setting) >= coarse - 1e-9 ? (target > state.setting ? "more" : "less") : target > state.setting + 1e-9 ? "fineMore" : "fineLess");
  const plan = (material: number, target: number, coarse: number) => (_t: number, s: IceCreamState) => {
    if (s.running) return {};
    if (s.level < JOURNEYS.length && s.material !== material) return { press: [`material${material + 1}`] };
    return { press: [Math.abs(s.setting - target) > 1e-9 ? press(s, target, coarse) : "go"] };
  };

  it("every journey is won with the keys by foam walls as thick as the van allows", () => {
    JOURNEYS.forEach((journey, level) => won(runArcadeLevel(iceCreamRescue, level, plan(3, journey.maxThicknessCm, 2), 60), journey.title));
  });

  it("steel walls melt it, and wood is not enough for the seaside", () => {
    lost(runArcadeLevel(iceCreamRescue, 0, plan(0, 2, 2), 60));
    expect(iceCreamTemperature(1, 2, JOURNEYS[1]!.maxThicknessCm, JOURNEYS[1]!.hours)).toBeGreaterThan(SOFT_CELSIUS);
    expect(iceCreamTemperature(0, 3, 2, 0)).toBeCloseTo(-18, 12);
    expect(iceCreamTemperature(1, 3, 8, 2)).toBeLessThan(iceCreamTemperature(1, 3, 4, 2));
  });

  it("every drink can be mixed with the keys, and a wrong mix is lost", () => {
    DRINKS.forEach((drink, index) => {
      const { minimum, maximum, fine, coarse } = drink.control;
      const good = Array.from({ length: Math.round((maximum - minimum) / fine) + 1 }, (_, i) => minimum + i * fine).filter((setting) => judgeDrink(drink, setting).success);
      expect(good.length, drink.title).toBeGreaterThan(0);
      const best = good.reduce((a, b) => (judgeDrink(drink, b).accuracy > judgeDrink(drink, a).accuracy ? b : a));
      const result = runArcadeLevel(iceCreamRescue, JOURNEYS.length + index, plan(0, best, coarse), 30);
      won(result, drink.title);
      expect(result.stars).toBe(3);
      lost(runArcadeLevel(iceCreamRescue, JOURNEYS.length + index, (_t, s) => ({ press: s.running ? [] : ["go"] }), 30), drink.title);
    });
  });

  it("a drink's result follows the ice and water energy balance", () => {
    const drink = DRINKS[0]!;
    expect(mixDrink(drink, 40)).toEqual(solveIceWaterMixture({ iceMassKilograms: 0.04, iceTemperatureCelsius: -10, waterMassKilograms: 0.3, waterTemperatureCelsius: 25 }));
  });

  it("a tap picks the insulation and a drag pulls the wall to its thickness", () => {
    let state = stepRescue(createRescue(0), touch(TILES[3]!.x, TILES[3]!.y), 1 / 30, 0);
    expect(INSULATORS[state.material]!.id).toBe("foam");
    state = stepRescue(state, touch(BOX.x + BOX.inner + state.setting * BOX.cm, BOX.y), 1 / 30, 0);
    state = stepRescue(state, touch(BOX.x + BOX.inner + 8 * BOX.cm, BOX.y, false), 1 / 30, 0);
    expect(state.setting).toBe(8);
  });
});

describe("Hot Air Balloon Race", () => {
  const targets: readonly ((x: number) => number)[] = [
    (x) => (x < 650 ? 170 : 60),
    (x) => (x < 480 ? 180 : x < 1060 ? 60 : 180),
    (x) => (x < 520 ? 170 : x < 1000 ? 40 : 0),
    () => 60,
    (x) => (x < 500 ? 130 : x < 1000 ? 205 : 80),
    (x) => (x < 760 ? 265 : 100),
    (x) => (x < 585 ? 40 : 0),
    (x) => (x < 450 ? 150 : x < 950 ? 90 : x < 1330 ? 60 : 0),
    (x) => (x < 500 ? 165 : x < 1000 ? 225 : x < 1520 ? 205 : 100),
    (x) => (x < 480 ? 175 : x < 1000 ? 80 : x < 1450 ? 200 : x < 1900 ? 60 : 0),
  ];
  /** Autopilot: choose a climb rate toward the target height and burn or vent to hold the matching air temperature. */
  const autopilot = (level: number) => {
    const float = calculateFloatTemperature(2800, 500, celsiusToKelvin(15));
    return (_t: number, s: BalloonRaceState) => {
      const target = targets[level]!(s.x + 120);
      const want = Math.max(-3, Math.min(2.5, (target - s.altitude) / 15));
      const set = float + 1.2 * Math.sign(want) * want * want + 3 * (want - s.climb);
      return { held: s.insideKelvin < set ? ["burn"] : s.insideKelvin > set + 6 ? ["vent"] : [] };
    };
  };

  it("an autopilot flies every course with the two keys", () => {
    COURSES.forEach((course, level) => won(runArcadeLevel(hotAirBalloonRace, level, autopilot(level), 900), course.title));
  });

  it("burning without a pause or giving up early loses, and pressing below the balloon burns", () => {
    const always = runArcadeLevel(hotAirBalloonRace, 0, () => ({ held: ["burn"] }), 900);
    lost(always);
    expect(always.state.insideKelvin > MAX_ENVELOPE_KELVIN || always.state.altitude > CEILING).toBe(true);
    lost(runArcadeLevel(hotAirBalloonRace, 0, (t) => ({ held: t < 60 ? ["burn"] : [] }), 900));
    expect(stepRace(createBalloonRace(), touch(300, 520), 1 / 30, 0).burning).toBe(true);
    expect(stepRace(createBalloonRace(), touch(300, 100), 1 / 30, 0).venting).toBe(true);
  });
});

describe("Penguin Igloo Builder", () => {
  const steps = (from: number, to: number, size: number) => Math.round((to - from) / size);
  const build = (design: IglooDesign) => (_t: number, s: IglooState) => {
    if (s.running) return {};
    const across = steps(s.design.radius, design.radius, 0.05);
    const up = design.wallCm - s.design.wallCm;
    return { press: [across ? (across > 0 ? "bigger" : "smaller") : up ? (up > 0 ? "thicker" : "thinner") : "go"] };
  };
  const winning = (level: number): IglooDesign | null => {
    for (let r = 10; r <= 50; r += 1)
      for (let wallCm = 5; wallCm <= 50; wallCm += 1) {
        const design = { radius: r / 20, wallCm };
        const facts = iglooFacts(level, design);
        const end = iglooTemperature(level, design, 12);
        if (facts.fits && facts.enoughSnow && end <= -0.2 && end >= NIGHTS[level]!.cosyFrom + 0.2) return design;
      }
    return null;
  };

  it("every night can be won with the keys", () => {
    NIGHTS.forEach((night, level) => {
      const design = winning(level);
      expect(design, night.title).not.toBeNull();
      won(runArcadeLevel(penguinIgloo, level, build(design!), 60), night.title);
    });
  });

  it("a snug igloo settles at T_out + P/U, a thick little one melts, and a tiny one is refused", () => {
    const facts = iglooFacts(0, { radius: 1, wallCm: 10 });
    expect(facts.steady).toBeCloseTo(NIGHTS[0]!.outsideCelsius + facts.heat / facts.conductance, 12);
    lost(runArcadeLevel(penguinIgloo, 0, build({ radius: 0.8, wallCm: 20 }), 60));
    const tiny = runArcadeLevel(penguinIgloo, 2, build({ radius: 0.5, wallCm: 10 }), 20);
    expect(tiny.verdict.status).toBe("playing");
    expect(tiny.state.problem).toBe("too-small");
  });

  const cook = (goal: Cooker) => (_t: number, s: IglooState) => {
    if (s.running) return {};
    const across = steps(s.cooker.diameter, goal.diameter, 0.05);
    const up = s.cooker.loss !== goal.loss ? Math.sign(WRAPS.indexOf(goal.loss) - WRAPS.indexOf(s.cooker.loss)) : Math.sign(goal.tilt - s.cooker.tilt) * (Math.abs(goal.tilt - s.cooker.tilt) >= 2 ? 1 : 0);
    return { press: [across ? (across > 0 ? "bigger" : "smaller") : up ? (up > 0 ? "thicker" : "thinner") : "go"] };
  };

  it("every meal can be cooked with the keys, and the starting cooker fails", () => {
    const goals: Cooker[] = [];
    for (const meal of MEALS) {
      const diameters = meal.diameter ? Array.from({ length: 41 }, (_, i) => Math.round(i * 5) / 100).filter((d) => d >= meal.diameter![0] && d <= meal.diameter![1]) : [meal.start.diameter];
      const tilts = meal.tilt ? [meal.start.tilt - 2 * Math.round((meal.start.tilt - SUN_ELEVATION) / 2)] : [meal.start.tilt];
      const losses = meal.lagging ? [...WRAPS] : [meal.start.loss];
      const all = diameters.flatMap((diameter) => tilts.flatMap((tilt) => losses.map((loss) => ({ diameter, tilt, loss }))));
      goals.push(all.reduce((a, b) => (runCooker(meal, b).accuracy > runCooker(meal, a).accuracy ? b : a)));
    }
    goals.forEach((goal, index) => {
      const level = NIGHTS.length + index;
      won(runArcadeLevel(penguinIgloo, level, cook(goal), 30), MEALS[index]!.title);
      lost(runArcadeLevel(penguinIgloo, level, (_t, s) => ({ press: s.running ? [] : ["go"] }), 30), MEALS[index]!.title);
    });
  });

  it("dragging the dome's side resizes it and the dish handle aims it", () => {
    let state = createIgloo(0);
    const [size] = handles(state);
    state = stepIgloo(state, touch(size!.x, size!.y), 1 / 30, 0);
    state = stepIgloo(state, touch(size!.x + 62.5, size!.y, false), 1 / 30, 0);
    expect(state.design.radius).toBeCloseTo(1, 9);
    const level = NIGHTS.length + 1;
    let dish = createIgloo(level);
    const [aim] = handles(dish);
    dish = stepIgloo(dish, touch(aim!.x, aim!.y), 1 / 30, level);
    dish = stepIgloo(dish, touch(430 + 100, 380 - 100, false), 1 / 30, level);
    expect(dish.cooker.tilt).toBe(45);
  });
});

describe("Material Detective", () => {
  /** Drop the mystery block, work out the suspect from the reading, drop that metal at the same mass and name it. */
  const solve = (level: number) => (_t: number, s: DetectiveState) => {
    const round = CASES[level]!;
    if (s.dunks.length === 0) return { press: ["dunk"] };
    const reading = s.dunks[0]!.celsius;
    const suspect = 1 + MATERIALS.reduce((best, material, i) => (Math.abs(dunkReading(round, material.name, round.mysteryKg) - reading) < Math.abs(dunkReading(round, MATERIALS[best]!.name, round.mysteryKg) - reading) ? i : best), 0);
    if (s.selected !== suspect) return { press: ["next"] };
    if (s.dunks.length === 1) {
      if (Math.abs(s.massKg - round.mysteryKg) > 1e-9) return { press: [s.massKg < round.mysteryKg ? "heavier" : "lighter"] };
      return { press: ["dunk"] };
    }
    return { press: ["name"] };
  };

  it("every case is solved with the keys in two drops", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(10);
    CASES.forEach((round, level) => {
      const result = runArcadeLevel(materialDetective, level, solve(level), 60);
      won(result, round.title);
      expect(result.state.dunks[1]!.celsius).toBeCloseTo(result.state.dunks[0]!.celsius, 9);
      expect(result.stars).toBe(3);
    });
  });

  it("in every case the six metals read clearly differently", () => {
    for (const round of CASES) {
      const readings = MATERIALS.map((material) => dunkReading(round, material.name, round.mysteryKg)).sort((a, b) => a - b);
      readings.slice(1).forEach((value, i) => expect(value - readings[i]!, round.id).toBeGreaterThan(0.15));
    }
  });

  it("a hot block gives the heat the water and cup gain", () => {
    const round = CASES[2]!;
    const final = dunkReading(round, "iron", 0.3);
    expect(0.3 * 450 * (round.hotCelsius - final)).toBeCloseTo((round.waterKg * 4186 + round.cup) * (final - 20), 6);
  });

  it("a wrong name loses, nothing can be named before the mystery block is dropped, and drops run out", () => {
    const wrong = runArcadeLevel(materialDetective, 0, (_t, s) => ({ press: [s.dunks.length === 0 ? "dunk" : s.selected !== 1 ? "next" : "name"] }), 20);
    lost(wrong);
    expect(wrong.verdict.message).toMatch(/Not lead/);
    const early = runArcadeLevel(materialDetective, 0, (_t, s) => ({ press: [s.selected !== 1 ? "next" : "name"] }), 3);
    expect(early.state.named).toBeNull();
    const spam = runArcadeLevel(materialDetective, 8, () => ({ press: ["dunk"] }), 10);
    expect(spam.state.dunks).toHaveLength(2);
    const tapped = runArcadeLevel(materialDetective, 0, (t) => (t === 0 ? { pointer: { x: BEAKER.x, y: BEAKER.y, down: true }, press: [POINTER_DOWN] } : {}), 1);
    expect(tapped.state.dunks).toHaveLength(1);
  });
});
