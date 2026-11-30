import { describe, expect, it } from "vitest";
import { runArcadeLevel } from "../../src/game-engine/arcade/arcadeModel";
import { BATCHES, GOLDEN_HIGH, popcornParty, type PopcornState } from "../../src/features/arcade-games/popcornParty";
import { DAYS, EMPTY_PLACEMENT, PALACE, costOf, cycleSlot, icePalaceKeeper, palaceHeat, type PalaceState, type Slot } from "../../src/features/arcade-games/icePalaceKeeper";
import { ROUNDS, moleculeMoshPit, mixing, sideCounts, sideKT, sortedColours, type MoshState } from "../../src/features/arcade-games/moleculeMoshPit";
import { calculateKTForHeight } from "../../src/physics/thermodynamics";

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
      const result = runArcadeLevel(popcornParty, level, cook(), batch.timeLimit + 1);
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
