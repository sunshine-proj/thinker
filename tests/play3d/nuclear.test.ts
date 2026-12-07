import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { PHYSICS_WORLDS } from "../../src/data/games/gameCatalog";
import { CHALLENGES } from "../../src/data/challenges/challengeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/play3d/arcadeModel";
import { POINTER_DOWN, type ArcadeInput, type ArcadeRules } from "../../src/game-engine/play3d/arcadeTypes";
import { MIGRATIONS, replacementPath, retiredWorldLinks } from "../../src/game-engine/progression/migration";
import type { Knob } from "../../src/game-engine/play3d/stageTune";
import { CASE_TRIES, type TuneCase } from "../../src/game-engine/play3d/tuneCase";
import { RETIRED_STICKER_PAGES } from "../../src/features/arcade/retiredStickers";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { CLOCKS, DECAY_CASES, DIGS, dateFind } from "../../src/features/games3d/fossil-detective/decay";
import { caseOf as decayCaseOf, findNow, fossilDetective, triesFor, type FossilState } from "../../src/features/games3d/fossil-detective/rules";
import { BEST_SPLIT, PEAK_VALUE, WALKS, bindingPerNucleonAt, decaysFor, splitEnergy } from "../../src/features/games3d/isotope-puzzle/chart";
import { PUZZLES, chartOf, isotopePuzzle, type IsotopeState } from "../../src/features/games3d/isotope-puzzle/rules";
import { ENERGY_CASES, HYDROGEN_TERAJOULES, REACTION_Q, SUN_TARGET_TONNES } from "../../src/features/games3d/mass-magic-market/cases";
import { STALLS, massMagicMarket, type MarketState } from "../../src/features/games3d/mass-magic-market/rules";
import { radiationGoalie } from "../../src/features/games3d/radiation-goalie/rules";
import { CRITICAL_INSERTION, LEVELS, SHIFT_SECONDS, reactivityFor, reactorOperator, type ReactorState } from "../../src/features/games3d/reactor-operator/rules";
import { FURNACES } from "../../src/features/games3d/star-furnace/furnace";
import { starFurnace, type FurnaceState } from "../../src/features/games3d/star-furnace/rules";
import { STABLE_LIGHT_NUCLEI } from "../../src/physics/nuclear";

const NO_INPUT: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };
const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");

/** The key that brings a value closer to its target: the biggest step that does not overshoot, else the smallest. */
function keyTowards(knob: Knob, value: number, target: number): string | null {
  const off = target - value;
  const keys = [...knob.keys].sort((a, b) => b[2] - a[2]);
  const smallest = keys[keys.length - 1]!;
  if (Math.abs(off) < smallest[2] / 2) return null;
  const [less, more] = keys.find((key) => key[2] <= Math.abs(off) + 1e-9) ?? smallest;
  return off > 0 ? more : less;
}

/** Taps an action once, then rests a step, so that each tap counts as new. */
function tapper<State>(rules: ArcadeRules<State>, choose: (state: State) => string | null) {
  let rest = false;
  return (_t: number, state: State): ArcadePlanStep => {
    rest = !rest;
    const id = rest ? choose(state) : null;
    // As in the game shell: a hold action reaches the rules as held, a one-shot as pressed.
    if (!id) return { held: [] };
    return rules.actions.find((action) => action.id === id)!.hold ? { held: [id] } : { held: [], press: [id] };
  };
}

/** Tunes a case to its answer with its keys, then presses the test key. */
const keys = <State>(rules: ArcadeRules<State>, entry: TuneCase, value: (state: State) => number, test: string) => tapper(rules, (state: State) => keyTowards(entry.knobs.value, value(state), entry.answer) ?? test);

/** Tests the same wrong value until the tries are gone. */
const stubborn = <State>(rules: ArcadeRules<State>, test: string) => tapper(rules, () => test);

const RULES: readonly ArcadeRules<never>[] = [isotopePuzzle, fossilDetective, starFurnace, reactorOperator, radiationGoalie, massMagicMarket] as unknown as ArcadeRules<never>[];

describe("the nuclear games in 3D", () => {
  it("are listed with ten or more levels each, every one loadable", () => {
    for (const game of RULES) {
      const entry = ARCADE_GAMES.find((candidate) => candidate.id === game.id)!;
      expect(entry.engine, game.id).toBe("3d");
      expect(entry.levelCount, game.id).toBe(game.levels.length);
      expect(entry.theme, game.id).toBe(game.theme);
      expect(game.levels.length, game.id).toBeGreaterThanOrEqual(10);
      expect(new Set(game.levels.map((level) => level.id)).size, game.id).toBe(game.levels.length);
      expect(GAME_3D_LOADERS[game.id], game.id).toBeDefined();
    }
  });

  it("describe and explain every level", () => {
    for (const game of RULES) {
      for (let level = 0; level < game.levels.length; level += 1) {
        const state = game.step(game.create(level), NO_INPUT, game.timing.fixedTimeStepSeconds, level);
        expect(game.describe(state, NO_INPUT, level).length, `${game.id} ${level}`).toBeGreaterThan(20);
        expect(game.science.explain(state, level).length, `${game.id} ${level}`).toBeGreaterThan(0);
        expect(game.verdict(state, level).status, `${game.id} ${level}`).toBe("playing");
        expect(game.hud(state, level)).toBeTruthy();
      }
    }
  });
});

describe("Isotope Puzzle", () => {
  it("builds every order with the keys and never pops", () => {
    PUZZLES.forEach((puzzle, level) => {
      const builds = puzzle.orders.map((order) => {
        const [z, a] = STABLE_LIGHT_NUCLEI.find(([zz, aa]) => (order.protons === undefined || zz === order.protons) && (order.massNumber === undefined || aa === order.massNumber))!;
        return { protons: z, neutrons: a - z };
      });
      const result = runArcadeLevel(isotopePuzzle, level, tapper(isotopePuzzle, (s: IsotopeState) => {
        const want = builds[s.done]!;
        if (s.protons !== want.protons) return s.protons < want.protons ? "addP" : "removeP";
        if (s.neutrons !== want.neutrons) return s.neutrons < want.neutrons ? "addN" : "removeN";
        return "test";
      }), 30);
      won(result, puzzle.title);
      expect(result.state.pops).toBe(0);
    });
  });

  it("pops a lopsided nucleus until the level is lost", () => {
    const result = runArcadeLevel(isotopePuzzle, 0, tapper(isotopePuzzle, (s: IsotopeState) => (s.protons < 2 ? "addP" : "test")), 10);
    expect(result.verdict.status).toBe("lost");
  });

  it("wins every chart level by keyboard: place cobalt-60, walk two decay chains, find the peak, split uranium", () => {
    for (let level = PUZZLES.length; level < isotopePuzzle.levels.length; level += 1) {
      const chart = chartOf(level)!;
      if (chart.kind === "tune") {
        won(runArcadeLevel(isotopePuzzle, level, keys(isotopePuzzle, chart.case, (s: IsotopeState) => s.lab!.tune.values.value, "test"), 60), chart.case.title);
        continue;
      }
      const need = decaysFor(chart.walk);
      const plan = [...Array<string>(need.alphas).fill("removeP"), ...Array<string>(need.betas).fill("addP"), "test"];
      let at = 0;
      won(runArcadeLevel(isotopePuzzle, level, tapper(isotopePuzzle, () => plan[at++] ?? null), 30), chart.walk.title);
    }
    expect(decaysFor(WALKS[1]!)).toEqual({ alphas: 8, betas: 6 });
  });

  it("loses a chart level after four wrong tries, and an undo takes a decay back", () => {
    for (const level of [10, 11, 13]) expect(runArcadeLevel(isotopePuzzle, level, stubborn(isotopePuzzle, "test"), 10).verdict.status).toBe("lost");
    let state = isotopePuzzle.step(isotopePuzzle.create(11), { ...NO_INPUT, pressed: new Set(["addP"]) }, 1 / 60, 11);
    expect(state.walk!.steps).toEqual(["beta-minus"]);
    state = isotopePuzzle.step(state, { ...NO_INPUT, pressed: new Set(["undo"]) }, 1 / 60, 11);
    expect(state.walk!.steps).toEqual([]);
  });

  it("peaks near iron and releases about 200 MeV from an even split", () => {
    expect(PEAK_VALUE).toBeGreaterThan(8.7);
    expect(PEAK_VALUE).toBeLessThan(8.9);
    expect(bindingPerNucleonAt(4)).toBeLessThan(bindingPerNucleonAt(56));
    expect(splitEnergy(BEST_SPLIT)).toBeGreaterThan(170);
    expect(splitEnergy(BEST_SPLIT)).toBeGreaterThan(splitEnergy(40));
  });
});

describe("Fossil Detective", () => {
  /** Chooses the clock, moves the marker with the keys, then dates the find. */
  const detective = (level: number) => tapper(fossilDetective, (s: FossilState) => {
    const find = findNow(level, s);
    const clock = find.ageYears > 1e6 ? 1 : 0;
    if (s.clock !== clock) return "clock";
    const off = Math.sqrt(find.ageYears / CLOCKS[clock]!.halfLifeYears) - s.tune.values.u;
    if (Math.abs(off) >= 0.1) return off > 0 ? "up" : "down";
    if (Math.abs(off) >= 0.0026) return off > 0 ? "more" : "less";
    return "date";
  });

  it("dates every find of every dig by keyboard", () => {
    DIGS.forEach((dig, level) => {
      const result = runArcadeLevel(fossilDetective, level, detective(level), 120);
      won(result, dig.title);
      expect(result.state.tries).toBe(dig.finds.length);
    });
  });

  it("closes the museum after too many wrong datings, and carbon-14 cannot date a dinosaur", () => {
    const result = runArcadeLevel(fossilDetective, 0, stubborn(fossilDetective, "date"), 20);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.tries).toBe(triesFor(0));
    expect(dateFind(DIGS[2]!.finds[0]!, 0, 3)).toBe("all-gone");
    expect(dateFind(DIGS[0]!.finds[0]!, 1, 0.001)).toBe("barely-changed");
  });

  it("wins and loses the three decay cases by keyboard", () => {
    DECAY_CASES.forEach((entry, index) => {
      const level = DIGS.length + index;
      expect(decayCaseOf(level)).toBe(entry);
      won(runArcadeLevel(fossilDetective, level, keys(fossilDetective, entry, (s: FossilState) => s.lab!.tune.values.value, "date"), 60), entry.title);
      expect(runArcadeLevel(fossilDetective, level, stubborn(fossilDetective, "date"), 10).verdict.status).toBe("lost");
    });
  });
});

describe("Star Furnace", () => {
  it("lights every furnace by keyboard and loses after four wrong ignitions", () => {
    FURNACES.forEach((entry, level) => {
      won(runArcadeLevel(starFurnace, level, keys(starFurnace, entry, (s: FurnaceState) => s.lab.tune.values.value, "ignite"), 90), entry.title);
      const cold = runArcadeLevel(starFurnace, level, stubborn(starFurnace, "ignite"), 10);
      expect(cold.verdict.status, entry.title).toBe("lost");
      expect(cold.state.lab.shots).toBe(CASE_TRIES);
    });
  });
});

describe("Mass Magic Market energy cases", () => {
  it("closes each case by keyboard, with answers from E = Δmc²", () => {
    expect(SUN_TARGET_TONNES).toBeCloseTo(4.26, 1);
    expect(HYDROGEN_TERAJOULES).toBeCloseTo(641, -1);
    expect(REACTION_Q).toBeCloseTo(17.59, 1);
    ENERGY_CASES.forEach((entry, index) => {
      const level = STALLS.length + index;
      won(runArcadeLevel(massMagicMarket, level, keys(massMagicMarket, entry, (s: MarketState) => s.lab!.tune.values.value, "zap"), 90), entry.title);
      expect(runArcadeLevel(massMagicMarket, level, stubborn(massMagicMarket, "zap"), 10).verdict.status).toBe("lost");
      expect(massMagicMarket.guess!.applies!(level)).toBe(false);
    });
    expect(massMagicMarket.guess!.applies!(0)).toBe(true);
  });
});

describe("Reactor Operator", () => {
  const insertionFor = (rho: number) => ((0.01 - rho) / 0.03) * 100;
  /** Pulls out to a slow rise, eases in when high, and trims around critical near the target. */
  const operator = (level: number) => tapper(reactorOperator, (s: ReactorState) => {
    const ratio = s.power / LEVELS[level]!.target;
    const rods = ratio < 0.85 ? insertionFor(0.0025) : ratio > 1.15 ? insertionFor(-0.003) : CRITICAL_INSERTION + 60 * (ratio - 1);
    const off = rods - s.tune.values.rods;
    if (Math.abs(off) >= 1) return off > 0 ? "push-fast" : "pull-fast";
    if (Math.abs(off) >= 0.05) return off > 0 ? "push" : "pull";
    return null;
  });

  it("settles every level on its target by keyboard", () => {
    LEVELS.forEach((entry, level) => won(runArcadeLevel(reactorOperator, level, operator(level), SHIFT_SECONDS), entry.title));
  });

  it("trips when the rods are yanked out, and the shift ends if nothing is done", () => {
    const yank = (steps: number) => {
      let left = steps;
      return tapper(reactorOperator, () => (left-- > 0 ? "pull-fast" : null));
    };
    expect(runArcadeLevel(reactorOperator, 0, yank(13), 60).verdict.message).toMatch(/Period trip/);
    // One long drag upwards pulls them almost all the way out.
    const flick = (time: number): ArcadePlanStep => ({ pointer: { x: 700, y: time === 0 ? 400 : 100, down: true }, press: time === 0 ? [POINTER_DOWN] : [] });
    expect(runArcadeLevel(reactorOperator, 0, flick, 5).verdict.message).toMatch(/Prompt-critical/);
    expect(runArcadeLevel(reactorOperator, 0, () => ({}), SHIFT_SECONDS).verdict.message).toMatch(/shift is over/);
    expect(reactivityFor(100 / 3)).toBeCloseTo(0, 12);
  });

  it("follows a drag: up pulls the rods out", () => {
    const at = (y: number, pressed = false): ArcadeInput => ({ ...NO_INPUT, pointer: { x: 700, y, down: true }, pressed: new Set(pressed ? [POINTER_DOWN] : []) });
    let state = reactorOperator.step(reactorOperator.create(0), at(300, true), 1 / 60, 0);
    state = reactorOperator.step(state, at(250), 1 / 60, 0);
    expect(state.tune.values.rods).toBeLessThan(CRITICAL_INSERTION - 2);
  });
});

describe("Nuclear Physics sign-off (ROADMAP task 315)", () => {
  const world = PHYSICS_WORLDS.find((entry) => entry.id === "nuclear")!;

  it("still teaches every topic", () => {
    const taught = new Set([...world.entries, ...ARCADE_GAMES.filter((game) => game.worldId === "nuclear")].flatMap((entry) => entry.topics));
    for (const topic of ["nuclear-structure", "isotopes", "radioactive-decay", "nuclear-fusion", "nuclear-fission", "mass-energy"]) expect(taught, topic).toContain(topic);
  });

  it("sends old addresses and results to the game that took each one in", () => {
    const links = new Map(retiredWorldLinks());
    const moved = { "isotope-explorer": "isotope-puzzle", "nuclear-puzzle": "isotope-puzzle", "energy-detective": "mass-magic-market", "fusion-simulator": "star-furnace", "half-life-challenge": "fossil-detective" };
    for (const [old, to] of Object.entries(moved)) {
      expect(world.entries.map((entry) => entry.id), old).not.toContain(old);
      expect(links.get(`worlds/nuclear/${old}`), old).toBe(`/games/${to}`);
    }
    expect(links.get("worlds/nuclear/reactor-operator")).toBe("/games/reactor-operator");
    expect(links.get("worlds/nuclear/reactor-operator/live")).toBe("/games/reactor-operator");
    expect(replacementPath("reactor-operator-arcade")).toMatch(/\/games\/reactor-operator/);
    expect(MIGRATIONS.merged["reactor-operator-live"]?.to).toBe("reactor-operator");
    expect(RETIRED_STICKER_PAGES.some((page) => page.id === "reactor-operator-arcade")).toBe(true);
  });

  it("keeps the half-life challenge badge for those who earned it", () => {
    expect(CHALLENGES.find((entry) => entry.id === "decay-detective")!.requirement).toEqual({ kind: "game-level", gameId: "fossil-detective", level: 13, before: { gameId: "half-life-challenge", minimumScore: 240 } });
  });
});
