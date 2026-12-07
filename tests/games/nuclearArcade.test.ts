import { describe, expect, it } from "vitest";
import { ARCADE_GAMES, isLiveArcadeGame } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeGameDefinition, type ArcadeRules } from "../../src/game-engine/arcade/arcadeTypes";
import { NUCLEAR_REACTIONS, calculateQValueMeV, type NuclearReaction, type Particle } from "../../src/physics/nuclear";
import { CORE, MELTDOWN, REACTOR_LEVELS, chainReactionPinball, createReactor, meterY, powerOf, stepReactor, untouched, type ReactorState } from "../../src/features/games3d/chain-reaction-pinball/rules";
import {
  GREENHOUSES,
  SHIELDS,
  SLOT_X,
  SOURCES,
  TRAY,
  alphaFizzle,
  createGreenhouse,
  laneLeak,
  laneY,
  mostDangerousLane,
  radiationGoalie,
  stepGoalie,
  stockLeft,
} from "../../src/features/games3d/radiation-goalie/rules";
import { PANS, SHELF, STALLS, afterIsHeavier, cardX, createMarket, massMagicMarket, shelfCards, stepMarket, type MarketState } from "../../src/features/games3d/mass-magic-market/rules";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const idle = { pointer: null, held: new Set<string>(), pressed: new Set<string>(), guess: null };
const tap = (x: number, y: number) => ({ ...idle, pointer: { x, y, down: true }, pressed: new Set([POINTER_DOWN]) });

describe("arcade catalog for the nuclear games", () => {
  it("lists the seven nuclear games with the right level counts", () => {
    const entries = ARCADE_GAMES.filter((game) => game.worldId === "nuclear" && !isLiveArcadeGame(game.id));
    expect(entries.map((game) => game.id).sort()).toEqual(["chain-reaction-pinball", "fossil-detective", "isotope-puzzle", "mass-magic-market", "radiation-goalie", "reactor-operator", "star-furnace"]);
    for (const definition of [chainReactionPinball, radiationGoalie, massMagicMarket] as const) {
      expect(entries.find((game) => game.id === definition.id)?.levelCount, definition.id).toBe(definition.levels.length);
      expect(definition.worldId).toBe("nuclear");
    }
  });
});

describe("Chain Reaction Pinball", () => {
  /** Hold both banks when the power is above the middle of the band, one bank inside it, none below it. */
  const operator = (level: number) => (_t: number, state: ReactorState): ArcadePlanStep => {
    const [low, high] = REACTOR_LEVELS[level]!.band;
    const power = powerOf(state);
    if (power > (low + high) / 2 || state.neutrons.length > 60) return { held: ["left-rods", "right-rods"] };
    if (power > low) return { held: ["left-rods"] };
    return {};
  };

  it("a steady operator lights the town on every level", () => {
    REACTOR_LEVELS.forEach((data, level) => {
      const result = runArcadeLevel(chainReactionPinball, level, operator(level), data.seconds + 1);
      won(result, data.id);
    });
  });

  it("left alone, every core grows into a meltdown (k > 1)", () => {
    REACTOR_LEVELS.forEach((data, level) => {
      const result = runArcadeLevel(chainReactionPinball, level, () => ({}), data.seconds + 1);
      expect(result.state.ended, data.id).toBe("meltdown");
      expect(result.verdict.message).toMatch(/Meltdown/);
      expect(result.state.neutrons.length).toBeGreaterThan(MELTDOWN);
    });
  });

  it("holding every rod in lets the reactor go dark (k < 1)", () => {
    for (const level of [0, 3, 6]) {
      const result = runArcadeLevel(chainReactionPinball, level, () => ({ held: ["left-rods", "right-rods"] }), 60);
      expect(result.state.ended).toBe("dark");
      expect(result.verdict.message).toMatch(/went dark/);
    }
  });

  it("holding a half of the core pushes that bank in; letting go springs it out", () => {
    let state = createReactor(0);
    const leftHalf = { ...idle, pointer: { x: CORE.x0 + 50, y: 200, down: true } };
    for (let i = 0; i < 60; i += 1) state = stepReactor(state, leftHalf, 1 / 60, 0);
    expect(state.depth.left).toBe(1);
    expect(state.depth.right).toBe(0);
    for (let i = 0; i < 30; i += 1) state = stepReactor(state, idle, 1 / 60, 0);
    expect(state.depth.left).toBeGreaterThan(0.5);
    expect(state.depth.left).toBeLessThan(1);
  });

  it("the guess is where the power meter really is after 3 s untouched", () => {
    const answer = chainReactionPinball.guess!.answer(createReactor(1), 1);
    expect(answer.y).toBe(meterY(REACTOR_LEVELS[1]!, powerOf(untouched(1, 3))));
    const played = runArcadeLevel(chainReactionPinball, 1, () => ({}), 3);
    expect(powerOf(played.state)).toBe(powerOf(untouched(1, 3)));
  });
});

describe("Radiation Goalie", () => {
  const PLANS: readonly (readonly (readonly string[])[])[] = [
    [["paper"]],
    [["paper"], ["aluminium"]],
    [["aluminium"], [], ["aluminium"]],
    [["lead", "lead", "lead"]],
    [["paper"], ["aluminium"], ["lead", "lead", "lead"]],
    [["lead", "lead", "lead"], ["paper"]],
    [["paper"], ["lead", "lead", "lead"], ["aluminium"], ["paper"]],
    [["lead", "lead", "lead"], ["aluminium"], ["paper"], ["lead", "lead", "lead"]],
    [["lead", "lead", "lead"], ["lead", "lead"]],
    [["aluminium"], [], ["lead", "lead", "lead"], ["aluminium"]],
  ];
  const builder = (plan: readonly (readonly string[])[]) => {
    const presses: string[] = [];
    plan.forEach((row) => {
      row.forEach((id) => presses.push(`pick-${id}`, "place"));
      presses.push("lane-down");
    });
    presses.push("start");
    return (): ArcadePlanStep => (presses.length ? { press: [presses.shift()!] } : {});
  };

  it("the right shields save every greenhouse; no shields lose it", () => {
    expect(PLANS.length).toBe(GREENHOUSES.length);
    GREENHOUSES.forEach((house, level) => {
      won(runArcadeLevel(radiationGoalie, level, builder(PLANS[level]!), 120), house.id);
      const none = runArcadeLevel(radiationGoalie, level, builder([]), 120);
      expect(none.verdict.status, house.id).toBe("lost");
      expect(none.verdict.message).toMatch(/leaves/);
    });
  });

  it("paper stops alphas but not betas; alphas 10 cm away never arrive; lead only thins gammas", () => {
    const [alphaAttack, betaBreeze, farAway, gammaGlow] = GREENHOUSES;
    expect(laneLeak(alphaAttack!.lanes[0]!, ["paper", null, null])).toBe(0);
    expect(laneLeak(betaBreeze!.lanes[1]!, ["paper", null, null])).toBeGreaterThan(0.9);
    expect(laneLeak(betaBreeze!.lanes[1]!, ["aluminium", "aluminium", null])).toBe(0);
    expect(alphaFizzle(farAway!.lanes[1]!)).toBeGreaterThan(0.3);
    expect(laneLeak(farAway!.lanes[1]!, [null, null, null])).toBe(0);
    const leaded = laneLeak(gammaGlow!.lanes[0]!, ["lead", "lead", "lead"]);
    expect(leaded).toBeGreaterThan(0);
    expect(leaded).toBeLessThan(0.05);
    expect(mostDangerousLane(GREENHOUSES.findIndex((h) => h.id === "mixed-bag"))).toBe(2);
    expect(SOURCES.cobalt.ray.kind).toBe("gamma");
    expect(SHIELDS.lead.thickness).toBe(1);
  });

  it("drag from the tray to a slot places a shield; tapping it takes it back; stock runs out", () => {
    const level = GREENHOUSES.findIndex((h) => h.id === "gamma-glow");
    const house = GREENHOUSES[level]!;
    let state = createGreenhouse(level);
    state = stepGoalie(state, tap(TRAY.x, TRAY.y0 + 2 * TRAY.step), 1 / 60, level);
    expect(state.selected).toBe("lead");
    state = stepGoalie(state, { ...idle, pointer: { x: SLOT_X[0]!, y: laneY(house, 0), down: false }, pressed: new Set([POINTER_UP]) }, 1 / 60, level);
    expect(state.shields[0]![0]).toBe("lead");
    for (const slot of [1, 2]) state = stepGoalie(state, tap(SLOT_X[slot]!, laneY(house, 0)), 1 / 60, level);
    expect(stockLeft(state, level, "lead")).toBe(0);
    state = stepGoalie(state, tap(SLOT_X[1]!, laneY(house, 0)), 1 / 60, level);
    expect(state.shields[0]![1]).toBeNull();
    expect(stockLeft(state, level, "lead")).toBe(1);
  });
});

describe("Mass Magic Market", () => {
  /** Reaction sequences (within the zaps) that reach the target, trying the shelf's products as they appear. */
  function solve(level: number): NuclearReaction[] | null {
    const stall = STALLS[level]!;
    const search = (shelf: Record<Particle, number>, energy: number, left: number, path: NuclearReaction[]): NuclearReaction[] | null => {
      if (energy >= stall.target) return path;
      if (left === 0) return null;
      for (const reaction of NUCLEAR_REACTIONS) {
        const need: Record<Particle, number> = {};
        for (const p of reaction.before) need[p] = (need[p] ?? 0) + 1;
        if (Object.entries(need).some(([p, n]) => (shelf[p] ?? 0) < n)) continue;
        const next: Record<Particle, number> = { ...shelf };
        for (const p of reaction.before) next[p] = (next[p] ?? 0) - 1;
        for (const p of reaction.after) next[p] = (next[p] ?? 0) + 1;
        const found = search(next, energy + calculateQValueMeV(reaction.before, reaction.after), left - 1, [...path, reaction]);
        if (found) return found;
      }
      return null;
    };
    return search({ ...stall.shelf }, 0, stall.zaps, []);
  }

  /** Taps shelf cards to build each recipe in turn (emptying a wrong pan first), then zaps. */
  const cook = (level: number, recipes: readonly NuclearReaction[]) => (_t: number, state: MarketState): ArcadePlanStep => {
    const recipe = recipes[state.zaps];
    if (!recipe) return {};
    const need = [...recipe.before];
    const pan = [...state.pan];
    for (const p of pan) {
      const at = need.indexOf(p);
      if (at < 0) return { press: ["clear"] };
      need.splice(at, 1);
    }
    if (need.length === 0) return { press: ["zap"] };
    const card = shelfCards(level, state).indexOf(need[0]!);
    return { pointer: { x: cardX(card), y: SHELF.y, down: true }, press: [POINTER_DOWN] };
  };

  it("every stall can be lit, and cooking the recipes with taps wins without wasting energy", () => {
    STALLS.forEach((stall, level) => {
      const recipes = solve(level);
      expect(recipes, stall.id).not.toBeNull();
      const result = runArcadeLevel(massMagicMarket, level, cook(level, recipes!), 30);
      won(result, stall.id);
      expect(result.stars).toBe(2);
    });
  });

  /** The same cook with the keyboard: ← → choose a nucleus, ↑ adds it, Backspace empties the pan, Space zaps. */
  const keyCook = (level: number, recipes: readonly NuclearReaction[]) => (_t: number, state: MarketState): ArcadePlanStep => {
    const recipe = recipes[state.zaps];
    if (!recipe) return {};
    const need = [...recipe.before];
    for (const p of state.pan) {
      const at = need.indexOf(p);
      if (at < 0) return { press: ["clear"] };
      need.splice(at, 1);
    }
    if (need.length === 0) return { press: ["zap"] };
    const card = shelfCards(level, state).indexOf(need[0]!);
    if (state.selected !== card) return { press: ["next"] };
    return { press: ["add"] };
  };

  it("every stall is also lit with the keyboard alone", () => {
    STALLS.forEach((stall, level) => {
      won(runArcadeLevel(massMagicMarket, level, keyCook(level, solve(level)!), 60), stall.id);
    });
  });

  it("zapping the carbon already on the scale costs energy and loses 'Which way?'", () => {
    const level = STALLS.findIndex((s) => s.id === "which-way");
    expect(afterIsHeavier(level)).toBe(true);
    expect(afterIsHeavier(0)).toBe(false);
    const result = runArcadeLevel(massMagicMarket, level, () => ({ press: ["zap"] }), 5);
    expect(result.verdict.status).toBe("lost");
    expect(result.state.energy).toBeLessThan(0);
    expect(result.state.costly).toBe(1);
    expect(result.verdict.message).toMatch(/HEAVIER/);
  });

  it("an unknown recipe is refused without using a zap; tapping the pan empties it", () => {
    let state = createMarket(1);
    state = stepMarket(state, { ...idle, pressed: new Set(["clear"]) }, 1 / 60, 1);
    expect(state.pan).toEqual([]);
    const cards = shelfCards(1, state);
    state = stepMarket(state, tap(cardX(cards.indexOf("H-2")), SHELF.y), 1 / 60, 1);
    state = stepMarket(state, tap(cardX(cards.indexOf("Li-7")), SHELF.y), 1 / 60, 1);
    state = stepMarket(state, { ...idle, pressed: new Set(["zap"]) }, 1 / 60, 1);
    expect(state.zaps).toBe(0);
    expect(state.message).toMatch(/doesn't know/);
    state = stepMarket(state, tap(PANS.before.x, PANS.before.y), 1 / 60, 1);
    expect(state.pan).toEqual([]);
    expect(state.shelf["Li-7"]).toBe(1);
  });

  it("the chain market needs the neutrons from the first split", () => {
    const level = STALLS.findIndex((s) => s.id === "chain-market");
    expect(solve(level)!.map((r) => r.id)).toEqual(["u235-fission", "u235-fission"]);
  });
});

describe("drawing the nuclear games", () => {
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

  /** Games on a 3D stage have rules only; their pictures are checked with the other 3D games. */
  function playAndDraw<State>(definition: ArcadeRules<State> & { readonly draw?: ArcadeGameDefinition<State>["draw"] }, presses: readonly string[], held: readonly string[] = []) {
    for (let level = 0; level < definition.levels.length; level += 1) {
      let state = definition.create(level);
      for (let i = 0; i < 300; i += 1) {
        const input = { ...idle, held: new Set(i % 90 < 45 ? held : []), pressed: new Set(i % 20 === 0 ? [presses[(i / 20) % presses.length]!] : []) };
        state = definition.step(state, input, definition.timing.fixedTimeStepSeconds, level);
        if (i % 25 === 0) for (const reducedMotion of [false, true]) expect(() => definition.draw?.(fakeContext(), state, input, { time: i / 60, reducedMotion }, level)).not.toThrow();
      }
      expect(definition.describe(state, idle, level).length).toBeGreaterThan(20);
      expect(definition.science.explain(state, level).length).toBeGreaterThan(0);
      expect(definition.verdict(state, level).message.length).toBeGreaterThan(5);
    }
  }

  it("draws, describes and explains every level while playing", () => {
    playAndDraw(chainReactionPinball, ["left-rods"], ["left-rods", "right-rods"]);
    playAndDraw(radiationGoalie, ["pick-paper", "place", "lane-down", "start", "pick-lead", "place"]);
    playAndDraw(massMagicMarket, ["zap", "clear", "add", "next", "add", "zap"]);
  });
});
