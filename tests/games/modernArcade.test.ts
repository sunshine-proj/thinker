import { describe, expect, it } from "vitest";
import { ARCADE_GAMES, isLiveArcadeGame } from "../../src/data/games/arcadeCatalog";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP } from "../../src/game-engine/arcade/arcadeTypes";
import { PAIR_THRESHOLD_GEV, calculateStripeSpacing, hadronContent } from "../../src/physics/quantum";
import { COMBINE_BUTTON, DIAL, STACKS, ZOO_LEVELS, countOf, createZoo, dialY, missingCards, stackSpot, particleZoo, remainingOrders, stepZoo, type ZooState } from "../../src/features/arcade-games/particleZoo";
import {
  BARRIER,
  EYE,
  GUN,
  NEEDED_DOTS,
  OVERLAP_TO_WIN,
  PAINT_LEVELS,
  WALL,
  WIDTH_KNOB,
  createPaint,
  doubleSlitPaintball,
  gunDialY,
  matchOf,
  patternHint,
  setupFor,
  slitY,
  stepPaint,
  tidy,
  wallY,
  widthKnobY,
} from "../../src/features/arcade-games/doubleSlitPaintball";
import type { GridPiece } from "../../src/physics/quantum";
import {
  GHOST_LEVELS,
  GHOST_TRIES,
  PIECE_OPTIONS,
  cellCentre,
  createGhost,
  doorSpot,
  drawOutcome,
  ghostHideAndSeek,
  judgeGhost,
  measureGhostLevel,
  nextPiece,
  stepGhost,
} from "../../src/features/arcade-games/ghostHideAndSeek";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const queue = (presses: readonly string[]) => {
  const left = [...presses];
  return (): ArcadePlanStep => (left.length ? { press: [left.shift()!] } : {});
};

describe("arcade catalog for the modern physics games", () => {
  it("lists the three modern physics games", () => {
    expect(ARCADE_GAMES.filter((game) => game.worldId === "modern-physics" && !isLiveArcadeGame(game.id)).map((game) => game.id).sort()).toEqual(["double-slit-paintball", "ghost-hide-and-seek", "particle-zoo"]);
  });
});

describe("Ghost Hide-and-Seek", () => {
  const describePiece = (piece: GridPiece | null | undefined) => (!piece ? "-" : piece.kind === "splitter" ? `S${piece.slant}` : piece.kind === "mirror" ? `M${piece.slant}` : piece.kind === "phase" ? "P" : "E");
  /** Every way to fill the slots within the inventory, written like "6,3:S\\". */
  function solutions(level: number): string[] {
    const entry = GHOST_LEVELS[level]!;
    const found: string[] = [];
    const fill = (index: number, placed: Record<string, GridPiece | null>) => {
      if (index === entry.slots.length) {
        if (judgeGhost(level, placed).ok) found.push(Object.entries(placed).filter(([, piece]) => piece).map(([key, piece]) => `${key}:${describePiece(piece)}`).join(" "));
        return;
      }
      const slot = entry.slots[index]!;
      for (const option of PIECE_OPTIONS) {
        const kind = option?.kind as keyof typeof entry.inventory | undefined;
        if (kind && Object.values(placed).filter((piece) => piece?.kind === kind).length >= (entry.inventory[kind] ?? 0)) continue;
        fill(index + 1, { ...placed, [slot]: option });
      }
    };
    fill(0, {});
    return found.sort();
  }

  /** Key presses that set each slot to its piece (cycling as a player would), then Release. */
  function builder(level: number, target: Record<string, GridPiece | null>) {
    const entry = GHOST_LEVELS[level]!;
    const presses: string[] = [];
    let placed: Record<string, GridPiece | null> = {};
    entry.slots.forEach((slot, index) => {
      if (index > 0) presses.push("next");
      for (let i = 0; i < 8 && JSON.stringify(placed[slot] ?? null) !== JSON.stringify(target[slot] ?? null); i += 1) {
        placed = { ...placed, [slot]: nextPiece(level, placed, slot) };
        presses.push("cycle");
      }
    });
    return queue([...presses, "release"]);
  }
  const parse = (solution: string): Record<string, GridPiece | null> =>
    Object.fromEntries(solution.split(" ").map((part) => {
      const [key, code] = part.split(":") as [string, string];
      const piece: GridPiece = code[0] === "S" ? { kind: "splitter", slant: code[1] as "/" } : code[0] === "M" ? { kind: "mirror", slant: code[1] as "/" } : code === "P" ? { kind: "phase" } : { kind: "eye" };
      return [key, piece];
    }));

  it("every level has a solution (and only the intended kinds), and building it wins on the first release", () => {
    expect(GHOST_LEVELS.map((_, level) => solutions(level))).toEqual([
      ["3,2:S/"],
      ["5,0:M\\ 5,4:M/"],
      ["6,3:S\\"],
      ["4,1:P", "4,3:P"].sort(),
      ["4,1:E"],
      ["6,3:S\\"],
      ["2,1:S/ 5,1:S/"],
      ["6,2:M\\ 1,4:M\\ 6,4:S\\ 3,2:P", "6,2:M\\ 1,4:M\\ 6,4:S\\ 3,4:P"].sort(),
    ]);
    GHOST_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(ghostHideAndSeek, level, builder(level, parse(solutions(level)[0]!)), 20);
      won(result, entry.id);
      expect(result.state.wrong).toBe(0);
      expect(result.stars).toBe(2);
    });
  });

  it("releasing the empty house never meets the goal, and three tries lose", () => {
    GHOST_LEVELS.forEach((entry, level) => {
      expect(judgeGhost(level, {}).ok, entry.id).toBe(false);
      const result = runArcadeLevel(ghostHideAndSeek, level, queue(Array.from({ length: GHOST_TRIES }, () => ["release", ...Array(240).fill("x")]).flat()), 40);
      expect(result.verdict.status, entry.id).toBe("lost");
    });
  });

  it("explains the chances, and the ghost's actual door is drawn from them", () => {
    const mz = GHOST_LEVELS.findIndex((entry) => entry.id === "always-gold");
    expect(judgeGhost(mz, {}).message).toMatch(/door A 50%, door B 50%/);
    const peek = GHOST_LEVELS.findIndex((entry) => entry.id === "peek");
    const peeked = measureGhostLevel(peek, { "4,1": { kind: "eye" } });
    expect(peeked.seen).toBeCloseTo(0.5, 12);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i += 1) {
      const outcome = drawOutcome(peeked, (i + 0.5) / 1000);
      counts[`${outcome.id}${outcome.eye ? "+seen" : ""}`] = (counts[`${outcome.id}${outcome.eye ? "+seen" : ""}`] ?? 0) + 1;
    }
    expect(counts).toEqual({ A: 250, B: 250, "A+seen": 250, "B+seen": 250 });
    const cat = GHOST_LEVELS.findIndex((entry) => entry.id === "sleeping-cat");
    expect(judgeGhost(cat, { "6,3": { kind: "splitter", slant: "\\" } }).message).toMatch(/never touched/);
  });

  it("tapping a slot cycles through the pieces in hand; the guess is the level's door", () => {
    let state = createGhost(0);
    const slot = cellCentre(GHOST_LEVELS[0]!.slots[0]!);
    const tap = { pointer: { ...slot, down: true }, held: new Set<string>(), pressed: new Set([POINTER_DOWN]), guess: null };
    state = stepGhost(state, tap, 1 / 60, 0);
    expect(state.placed["3,2"]).toEqual({ kind: "splitter", slant: "/" });
    state = stepGhost(state, tap, 1 / 60, 0);
    expect(state.placed["3,2"]).toEqual({ kind: "splitter", slant: "\\" });
    state = stepGhost(state, tap, 1 / 60, 0);
    expect(state.placed["3,2"]).toBeNull();
    expect(ghostHideAndSeek.guess!.answer(createGhost(0), 0)).toEqual(doorSpot(GHOST_LEVELS[0]!.doors[0]!));
  });
});

describe("Double-Slit Paintball", () => {
  /** Drags each knob to the level's target (and taps the eye if needed), then holds Fire. */
  function painter(level: number, settings = PAINT_LEVELS[level]!.target) {
    const entry = PAINT_LEVELS[level]!;
    const steps: ArcadePlanStep[] = [];
    const drag = (from: { x: number; y: number }, to: { x: number; y: number }) => steps.push({ pointer: { ...from, down: true }, press: [POINTER_DOWN] }, { pointer: { ...to, down: true } }, { pointer: { ...to, down: false }, press: [POINTER_UP] });
    if (entry.knobs.includes("d")) drag({ x: BARRIER.x, y: slitY(entry.start.d).upper }, { x: BARRIER.x, y: slitY(settings.d).upper });
    if (entry.knobs.includes("a")) drag({ x: WIDTH_KNOB.x, y: widthKnobY(entry.start.a) }, { x: WIDTH_KNOB.x, y: widthKnobY(settings.a) });
    if (entry.knobs.includes("v")) drag({ x: GUN.x, y: gunDialY(entry.start.v) }, { x: GUN.x, y: gunDialY(settings.v) });
    if (entry.start.detector !== settings.detector) steps.push({ pointer: { ...EYE, down: true }, press: [POINTER_DOWN] }, { pointer: { ...EYE, down: false }, press: [POINTER_UP] });
    return (): ArcadePlanStep => steps.shift() ?? { held: ["fire"] };
  }

  it("every level is won by setting the target's slits and painting enough dots", () => {
    PAINT_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(doubleSlitPaintball, level, painter(level), 60);
      won(result, entry.id);
      expect(result.state.settings).toEqual(entry.target);
      expect(result.state.dots.length).toBeGreaterThanOrEqual(NEEDED_DOTS);
      expect(result.stars).toBe(2);
    });
  });

  it("every level is also won with the keyboard alone: ↑ ↓ spacing, ← → width, Q E speed, W eye, hold Space", () => {
    PAINT_LEVELS.forEach((entry, level) => {
      const target = entry.target;
      const result = runArcadeLevel(
        doubleSlitPaintball,
        level,
        (_t, state): ArcadePlanStep => {
          const now = state.settings;
          const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
          let key: string | null = null;
          if (!close(now.d, target.d)) key = now.d < target.d ? "wider-apart" : "closer";
          else if (!close(now.a, target.a)) key = now.a < target.a ? "wider-slits" : "narrower-slits";
          else if (!close(now.v, target.v)) key = now.v < target.v ? "faster" : "slower";
          if (key) return { held: [key] };
          if (now.detector !== target.detector) return { press: ["detector"] };
          return { held: ["fire-key"] };
        },
        90,
      );
      won(result, entry.id);
      expect(result.state.settings).toEqual(target);
    });
  });

  it("firing with the starting slits never matches, and the electrons run out", () => {
    PAINT_LEVELS.forEach((entry, level) => {
      expect(matchOf(entry.start, entry.target), entry.id).toBeLessThan(OVERLAP_TO_WIN - 0.1);
      const result = runArcadeLevel(doubleSlitPaintball, level, () => ({ held: ["fire"] }), 60);
      expect(result.verdict.status, entry.id).toBe("lost");
    });
  });

  it("the wrong detector setting never matches, and hints point the right way", () => {
    for (const entry of PAINT_LEVELS) {
      expect(tidy(entry.target), entry.id).toEqual(entry.target);
      expect(tidy(entry.start), entry.id).toEqual(entry.start);
    }
    for (const entry of PAINT_LEVELS) expect(matchOf({ ...entry.target, detector: !entry.target.detector }, entry.target)).toBeLessThan(0.75);
    const first = PAINT_LEVELS[0]!;
    expect(patternHint({ ...first.target, d: 1.5 }, first.target)).toMatch(/too close together/);
    expect(patternHint({ ...first.target, d: 0.7 }, first.target)).toMatch(/too far apart/);
    expect(patternHint({ ...first.target, a: 0.5 }, first.target)).toMatch(/too narrow: make the slits narrower/);
    expect(patternHint({ ...first.target, detector: true }, first.target)).toMatch(/Switch the detector off/);
  });

  it("dots follow the stripes; keys move the knobs a notch at a time; the guess is the first dark gap", () => {
    const result = runArcadeLevel(doubleSlitPaintball, 0, painter(0), 60);
    const spacing = calculateStripeSpacing(setupFor(PAINT_LEVELS[0]!.target));
    const near = result.state.dots.filter((dot) => Math.abs(dot.y / spacing - Math.round(dot.y / spacing)) < 0.25).length / result.state.dots.length;
    expect(near).toBeGreaterThan(0.72);
    let state = createPaint(0);
    const hold = { pointer: null, held: new Set(["closer"]), pressed: new Set<string>(), guess: null };
    for (let i = 0; i < 60; i += 1) state = stepPaint(state, hold, 1 / 60, 0);
    expect(state.settings.d).toBeCloseTo(1.7, 9);
    expect(doubleSlitPaintball.guess!.answer(createPaint(0), 0)).toEqual({ x: WALL.x, y: wallY(spacing / 2) });
    expect(tidy({ d: 0.5, a: 0.9, v: 1000, detector: false })).toEqual({ d: 0.5, a: 0.4, v: 800, detector: false });
  });
});

describe("Particle Zoo", () => {
  /**
   * A careful player: sets the lowest energy that can make the cards still missing, smashes until it has them,
   * then taps each order's cards into the bowl and combines.
   */
  function collector(level: number) {
    const steps: ArcadePlanStep[] = [];
    let energySet = -1;
    return (_time: number, state: ZooState): ArcadePlanStep => {
      if (steps.length) return steps.shift()!;
      const left = remainingOrders(level, state.done);
      if (!left.length) return {};
      const missing = missingCards(left, [...state.hand, ...state.bowl]);
      if (missing.length) {
        const energy = Math.max(...missing.map((card) => PAIR_THRESHOLD_GEV[card.flavour])) * 1.02;
        if (energy !== energySet) {
          energySet = energy;
          const y = dialY(energy);
          steps.push({ pointer: { x: DIAL.x, y: dialY(state.energy), down: true }, press: [POINTER_DOWN] }, { pointer: { x: DIAL.x, y, down: true } }, { pointer: { x: DIAL.x, y, down: false }, press: [POINTER_UP] });
          return steps.shift()!;
        }
        return { press: ["smash"] };
      }
      // Tap the next order's cards (the hand shifts as cards leave, so one card per step), then Combine.
      const want = hadronContent(left[0]!);
      const needed = want.filter((card) => {
        const inBowl = state.bowl.filter((c) => c.flavour === card.flavour && c.anti === card.anti).length;
        const wanted = want.filter((c) => c.flavour === card.flavour && c.anti === card.anti).length;
        return inBowl < wanted;
      });
      if (!needed.length) return { pointer: { ...COMBINE_BUTTON, down: true }, press: [POINTER_DOWN] };
      const index = STACKS.findIndex((card) => card.flavour === needed[0]!.flavour && card.anti === needed[0]!.anti);
      return { pointer: { ...stackSpot(index), down: true }, press: [POINTER_DOWN] };
    };
  }

  it("every level is won by smashing just above the needed energy and building each order", () => {
    ZOO_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(particleZoo, level, collector(level), 120);
      won(result, entry.id);
      expect(result.state.mistakes).toBe(0);
      expect(result.state.powerUsed, entry.id).toBeLessThan(0.75 * entry.power);
      expect(result.stars).toBe(2);
    });
  });

  /** The same careful player with the keyboard: ↑ ↓ energy, Space smashes, ← → choose a card, Enter adds it, C combines. */
  function keyCollector(level: number) {
    let tick = 0;
    return (_time: number, state: ZooState): ArcadePlanStep => {
      tick += 1;
      const left = remainingOrders(level, state.done);
      if (!left.length) return {};
      const missing = missingCards(left, [...state.hand, ...state.bowl]);
      if (missing.length) {
        const needed = Math.max(...missing.map((card) => PAIR_THRESHOLD_GEV[card.flavour]));
        if (state.energy < needed) return tick % 2 ? { held: ["energy-up"] } : {};
        if (state.energy > needed * 1.08) return tick % 2 ? { held: ["energy-down"] } : {};
        return { press: ["smash"] };
      }
      const want = hadronContent(left[0]!);
      const needed = want.filter((card) => state.bowl.filter((c) => c.flavour === card.flavour && c.anti === card.anti).length < want.filter((c) => c.flavour === card.flavour && c.anti === card.anti).length);
      if (!needed.length) return { press: ["combine"] };
      const index = STACKS.findIndex((card) => card.flavour === needed[0]!.flavour && card.anti === needed[0]!.anti);
      if (state.selected !== index) return { press: [state.selected < index ? "next" : "previous"] };
      return { press: ["add"] };
    };
  }

  it("every level is also won with the keyboard alone", () => {
    ZOO_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(particleZoo, level, keyCollector(level), 180);
      won(result, entry.id);
      expect(result.state.mistakes).toBe(0);
    });
  });

  it("spending all the power in one smash can't fill an order (every order needs two or more pairs), so it loses", () => {
    ZOO_LEVELS.forEach((entry, level) => {
      if (entry.power > 12) return;
      const steps: ArcadePlanStep[] = [{ pointer: { x: DIAL.x, y: dialY(entry.startEnergy), down: true }, press: [POINTER_DOWN] }, { pointer: { x: DIAL.x, y: dialY(entry.power), down: true } }, { pointer: { x: DIAL.x, y: dialY(entry.power), down: false }, press: [POINTER_UP] }];
      const result = runArcadeLevel(particleZoo, level, () => steps.shift() ?? { press: ["smash"] }, 60);
      expect(result.verdict.status, entry.id).toBe("lost");
    });
  });

  it("explains combinations that can't exist, and lets a quark and its own antiquark turn into light", () => {
    const input = (pressed: string[]) => ({ pointer: null, held: new Set<string>(), pressed: new Set(pressed), guess: null });
    let state: ZooState = { ...createZoo(0), hand: [{ flavour: "u", anti: false }, { flavour: "u", anti: false }, { flavour: "u", anti: true }] };
    expect(countOf(state.hand, { flavour: "u", anti: false })).toBe(2);
    state = stepZoo(state, input(["add"]), 1 / 60, 0);
    state = stepZoo(state, input(["add"]), 1 / 60, 0);
    state = stepZoo(state, input(["combine"]), 1 / 60, 0);
    expect(state.message).toMatch(/charge \+1⅓\. Two quarks can't be colour-neutral/);
    expect(state.mistakes).toBe(1);
    state = stepZoo(state, input(["back"]), 1 / 60, 0);
    state = { ...state, selected: STACKS.findIndex((card) => card.flavour === "u" && card.anti) };
    state = stepZoo(state, input(["add"]), 1 / 60, 0);
    state = stepZoo(state, input(["combine"]), 1 / 60, 0);
    expect(state.message).toMatch(/π0.*turns into light/);
    expect(state.bowl).toEqual([]);
    expect(state.hand).toHaveLength(1);
  });

  it("strange pairs appear only above about 1 GeV; the guess is the highest threshold the order needs", () => {
    const strange = ZOO_LEVELS.findIndex((entry) => entry.id === "strange-visitors");
    expect(particleZoo.guess!.answer(createZoo(strange), strange)).toEqual({ x: DIAL.x, y: dialY(PAIR_THRESHOLD_GEV.s) });
    expect(particleZoo.guess!.answer(createZoo(0), 0)).toEqual({ x: DIAL.x, y: dialY(PAIR_THRESHOLD_GEV.u) });
    let state = createZoo(strange);
    for (let i = 0; i < 6; i += 1) state = stepZoo(state, { pointer: null, held: new Set(), pressed: new Set(["smash"]), guess: null }, 1 / 60, strange);
    expect(state.hand.some((card) => card.flavour === "s")).toBe(false);
    expect(missingCards(["proton"], [{ flavour: "u", anti: false }])).toEqual([{ flavour: "u", anti: false }, { flavour: "d", anti: false }]);
  });
});
