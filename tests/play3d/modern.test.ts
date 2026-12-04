import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { findCatalogEntry } from "../../src/data/games/gameCatalog";
import { atomBuilder, buildOf, LASER_LEVELS, type AtomState } from "../../src/features/games3d/atom-builder/rules";
import { PARTS, judgeAtom, BUILDS, type Atom } from "../../src/features/games3d/atom-builder/build";
import { IONISE, PARTIES, absorb, atomDisco, ionisationEdge, lineFor, type DiscoState } from "../../src/features/games3d/atom-disco/rules";
import { BEAMS, judgeBeam } from "../../src/features/games3d/double-slit-paintball/beam";
import { BARRIER, DRAG, EYE, GUN, NEEDED_DOTS, PAINT_LEVELS, doubleSlitPaintball, matchOf, OVERLAP_TO_WIN, type PaintState } from "../../src/features/games3d/double-slit-paintball/rules";
import { DIALS, judgeDial } from "../../src/features/games3d/ghost-hide-and-seek/dials";
import { GHOST_LEVELS, PIECE_OPTIONS, ghostHideAndSeek, judgeGhost, nextPiece } from "../../src/features/games3d/ghost-hide-and-seek/rules";
import { GHOSTS_PER_RUN, MAZES, ghostParticleMaze, passChance, wallKnobs } from "../../src/features/games3d/ghost-particle-maze/rules";
import { CASES, ELECTRON_ENERGY_MEV, judgeCase } from "../../src/features/games3d/particle-zoo/detective";
import { RING, STACKS, ZOO_LEVELS, missingCards, particleZoo, remainingOrders, type ZooState } from "../../src/features/games3d/particle-zoo/rules";
import { ROBOTS, lampKnobs, panelOutput, solarPowerPlant } from "../../src/features/games3d/solar-power-plant/rules";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { runArcadeLevel, type ArcadePlanStep } from "../../src/game-engine/arcade/arcadeModel";
import { POINTER_DOWN, POINTER_UP, type ArcadeRules } from "../../src/game-engine/arcade/arcadeTypes";
import { WAVELENGTH_KNOB } from "../../src/game-engine/play3d/photonKnob";
import type { Knob } from "../../src/game-engine/play3d/stageTune";
import { MIGRATIONS, retiredWorldLinks } from "../../src/game-engine/progression/migration";
import type { GridPiece } from "../../src/physics/quantum";
import { PAIR_THRESHOLD_GEV, calculateTransitionWavelengthNm, electronShells, hadronContent } from "../../src/physics/quantum";

const won = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("won");
const lost = (result: { verdict: { status: string; message: string } }, label: string) => expect(result.verdict.status, `${label}: ${result.verdict.message}`).toBe("lost");

/**
 * A keyboard player: each other step presses the key `choose` names, as the 3D shell delivers it (held actions as held,
 * the rest as presses), and lets go in between, so every tap is one step.
 */
function keys<State>(rules: ArcadeRules<State>, choose: (state: State) => string | null) {
  const holds = new Set(rules.actions.filter((action) => action.hold).map((action) => action.id));
  let rest = false;
  return (_time: number, state: State): ArcadePlanStep => {
    rest = !rest;
    if (!rest) return {};
    const id = choose(state);
    if (!id) return {};
    return holds.has(id) ? { held: [id] } : { press: [id] };
  };
}

/** The key that brings a value closer to its target, biggest step that doesn't overshoot first; null once there. */
function toward(knob: Knob, value: number, target: number): string | null {
  const gap = target - value;
  if (Math.abs(gap) < knob.step / 2) return null;
  const pair = [...knob.keys].sort((a, b) => b[2] - a[2]).find(([, , change]) => change <= Math.abs(gap) + knob.step / 2);
  return pair ? pair[gap > 0 ? 1 : 0] : null;
}

const GAMES = [ghostHideAndSeek, doubleSlitPaintball, particleZoo, atomBuilder, atomDisco, ghostParticleMaze, solarPowerPlant] as readonly ArcadeRules<unknown>[];

describe("arcade catalog for the modern physics games", () => {
  it("lists the seven rebuilt games, all in 3D, with ten or more levels and a loader", () => {
    const world = ARCADE_GAMES.filter((game) => game.worldId === "modern-physics");
    expect(world.map((game) => game.id).sort()).toEqual(GAMES.map((game) => game.id).sort());
    expect(world.every((game) => game.engine === "3d")).toBe(true);
    for (const game of GAMES) {
      expect(game.levels.length, game.id).toBeGreaterThanOrEqual(10);
      expect(new Set(game.levels.map((level) => level.id)).size, game.id).toBe(game.levels.length);
      expect(world.find((entry) => entry.id === game.id)!.levelCount, game.id).toBe(game.levels.length);
      expect(findCatalogEntry(game.id)?.path, game.id).toBe(`/games/${game.id}`);
      expect(GAME_3D_LOADERS[game.id], game.id).toBeDefined();
    }
  });

  it("keeps every topic taught, and carries old games' levels and addresses on", () => {
    const topics = new Set(ARCADE_GAMES.filter((game) => game.worldId === "modern-physics").flatMap((game) => game.topics));
    for (const topic of ["atomic-structure", "quantum-mechanics", "wave-particle-duality", "particle-physics", "photoelectric-effect", "light-spectrum", "lorentz-force"]) expect(topics, topic).toContain(topic);
    const links = new Map(retiredWorldLinks());
    expect(links.get("worlds/modern-physics/quantum-puzzle")).toBe("/games/ghost-hide-and-seek");
    expect(links.get("worlds/modern-physics/wave-or-particle")).toBe("/games/double-slit-paintball");
    expect(links.get("worlds/modern-physics/particle-detective")).toBe("/games/particle-zoo");
    expect(links.get("worlds/modern-physics/atom-builder")).toBe("/games/atom-builder");
    expect(links.get("worlds/modern-physics/atom-builder/live")).toBe("/games/atom-builder");
    expect(MIGRATIONS.merged["atom-builder-arcade"]?.level?.(7)).toBe(7);
    // The old ten laser levels stay first, in order, so carried-over stars land on the same levels.
    expect(atomBuilder.levels.slice(0, 10).map((level) => level.id)).toEqual(Array.from({ length: 10 }, (_, index) => `atom-${index + 1}`));
  });

  it("fills electron shells from the inside, and refuses what the school model cannot", () => {
    expect(electronShells(0)).toEqual([]);
    expect(electronShells(2)).toEqual([2]);
    expect(electronShells(10)).toEqual([2, 8]);
    expect(electronShells(20)).toEqual([2, 8, 8, 2]);
    for (const bad of [-1, 21, 1.5]) expect(() => electronShells(bad)).toThrow(RangeError);
  });
});

describe("the science underneath", () => {
  it("hydrogen lines, tunnelling and the photoelectric threshold", () => {
    expect(lineFor(2, 3)).toBeCloseTo(656.1, 0);
    expect(ionisationEdge(1)).toBeCloseTo(91.1, 0);
    expect(absorb(2, 600)).toBeNull();
    expect(passChance(0, 0.3)).toBeLessThan(passChance(0, 0.2));
    expect(passChance(2, 0.02)).toBeLessThan(passChance(0, 0.02));
    const red = panelOutput(0, 650, 2);
    expect(red.kinetic).toBe(0);
    expect(red.milliamps).toBe(0);
    expect(panelOutput(0, 400, 2).milliamps).toBeCloseTo(2 * panelOutput(0, 400, 1).milliamps, 9);
  });
});

describe("Ghost Hide-and-Seek", () => {
  /** The first way (if any) to fill a house level's rooms from the pieces in hand that meets its goal. */
  function solve(level: number): Record<string, GridPiece | null> {
    const entry = GHOST_LEVELS[level]!;
    const fill = (index: number, placed: Record<string, GridPiece | null>): Record<string, GridPiece | null> | null => {
      if (index === entry.slots.length) return judgeGhost(level, placed).ok ? placed : null;
      for (const option of PIECE_OPTIONS) {
        const kind = option?.kind as keyof typeof entry.inventory | undefined;
        if (kind && Object.values(placed).filter((piece) => piece?.kind === kind).length >= (entry.inventory[kind] ?? 0)) continue;
        const found = fill(index + 1, { ...placed, [entry.slots[index]!]: option });
        if (found) return found;
      }
      return null;
    };
    const found = fill(0, {});
    if (!found) throw new Error(`no solution for ${entry.id}`);
    return found;
  }

  function builder(level: number) {
    const entry = GHOST_LEVELS[level]!;
    const target = solve(level);
    const presses: string[] = [];
    let placed: Record<string, GridPiece | null> = {};
    entry.slots.forEach((slot, index) => {
      if (index > 0) presses.push("next");
      for (let i = 0; i < 8 && JSON.stringify(placed[slot] ?? null) !== JSON.stringify(target[slot] ?? null); i += 1) {
        placed = { ...placed, [slot]: nextPiece(level, placed, slot) };
        presses.push("cycle");
      }
    });
    presses.push("release");
    return keys(ghostHideAndSeek, () => presses.shift() ?? null);
  }

  /** Whole degrees that meet each dial level. */
  const ANGLES = [120, 60, 30];

  it("every house and dial level is won by keyboard", () => {
    GHOST_LEVELS.forEach((entry, level) => won(runArcadeLevel(ghostHideAndSeek, level, builder(level), 30), entry.id));
    DIALS.forEach((entry, index) => {
      const knob = entry.knobs.angle;
      const play = keys(ghostHideAndSeek, (state) => toward(knob, state.dial!.tune.values.angle, ANGLES[index]!) ?? "release");
      const result = runArcadeLevel(ghostHideAndSeek, GHOST_LEVELS.length + index, play, 30);
      won(result, entry.id);
      expect(ghostHideAndSeek.stars(result.state, GHOST_LEVELS.length + index, false)).toBe(3);
    });
  });

  it("every level is lost by releasing without setting anything", () => {
    ghostHideAndSeek.levels.forEach((entry, level) => {
      let frame = 0;
      lost(runArcadeLevel(ghostHideAndSeek, level, () => ((frame += 1) % 300 === 1 ? { press: ["release"] } : {}), 60), entry.id);
    });
    for (const entry of DIALS) expect(judgeDial(entry, entry.start.angle).ok, entry.id).toBe(false);
  });
});

describe("Double-Slit Paintball", () => {
  const painter = (level: number) => {
    const target = PAINT_LEVELS[level]!.target;
    let tick = 0;
    return (_time: number, state: PaintState): ArcadePlanStep => {
      tick += 1;
      const now = state.settings;
      const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;
      let key: string | null = null;
      if (!close(now.d, target.d)) key = now.d < target.d ? "wider-apart" : "closer";
      else if (!close(now.a, target.a)) key = now.a < target.a ? "wider-slits" : "narrower-slits";
      else if (!close(now.v, target.v)) key = now.v < target.v ? "faster" : "slower";
      if (key) return { held: [key] };
      if (now.detector !== target.detector) return tick % 2 ? { press: ["detector"] } : {};
      return { held: ["fire-key"] };
    };
  };
  /** A voltage (V) or speed (m/s) that meets each beam level. */
  const BEAM_VALUES = [150, 38, 3230];

  it("every painting and beam level is won by keyboard", () => {
    PAINT_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(doubleSlitPaintball, level, painter(level), 90);
      won(result, entry.id);
      expect(result.state.dots.length).toBeGreaterThanOrEqual(NEEDED_DOTS);
    });
    BEAMS.forEach((entry, index) => {
      const play = keys(doubleSlitPaintball, (state: PaintState) => toward(entry.knobs.beam, state.beam!.tune.values.beam, BEAM_VALUES[index]!) ?? "fire-key");
      const result = runArcadeLevel(doubleSlitPaintball, PAINT_LEVELS.length + index, play, 60);
      won(result, entry.id);
      expect(result.state.beam!.shots).toBe(1);
    });
  });

  it("the painting levels are also won by dragging on the slits and the gun", () => {
    PAINT_LEVELS.forEach((entry, level) => {
      const steps: ArcadePlanStep[] = [];
      const drag = (from: { x: number; y: number }, to: { x: number; y: number }) => steps.push({ pointer: { ...from, down: true }, press: [POINTER_DOWN] }, { pointer: { ...to, down: true } }, { pointer: { ...to, down: false }, press: [POINTER_UP] });
      const slits = { x: BARRIER.x, y: 200 };
      if (entry.knobs.includes("d")) drag(slits, { x: slits.x, y: slits.y - (entry.target.d - entry.start.d) / DRAG.d });
      if (entry.knobs.includes("a")) drag(slits, { x: slits.x + (entry.target.a - entry.start.a) / DRAG.a, y: slits.y });
      if (entry.knobs.includes("v")) drag(GUN, { x: GUN.x + (entry.target.v - entry.start.v) / DRAG.v, y: GUN.y });
      if (entry.start.detector !== entry.target.detector) steps.push({ pointer: { ...EYE, down: true }, press: [POINTER_DOWN] }, { pointer: { ...EYE, down: false }, press: [POINTER_UP] });
      const result = runArcadeLevel(doubleSlitPaintball, level, () => steps.shift() ?? { held: ["fire"] }, 60);
      won(result, entry.id);
      expect(result.state.settings).toEqual(entry.target);
    });
  });

  it("every level is lost by firing without setting anything", () => {
    PAINT_LEVELS.forEach((entry, level) => {
      expect(matchOf(entry.start, entry.target), entry.id).toBeLessThan(OVERLAP_TO_WIN);
      lost(runArcadeLevel(doubleSlitPaintball, level, () => ({ held: ["fire"] }), 60), entry.id);
    });
    BEAMS.forEach((entry, index) => {
      expect(judgeBeam(entry, entry.start.beam).ok, entry.id).toBe(false);
      lost(runArcadeLevel(doubleSlitPaintball, PAINT_LEVELS.length + index, keys(doubleSlitPaintball, () => "fire-key"), 5), entry.id);
    });
  });
});

describe("Particle Zoo", () => {
  /** A careful keyboard player: smashes just above the energy still needed, then builds each order in the bowl. */
  function collector(level: number) {
    let tick = 0;
    return (_time: number, state: ZooState): ArcadePlanStep => {
      tick += 1;
      if (tick % 2 === 0) return {};
      const left = remainingOrders(level, state.done);
      if (!left.length) return {};
      const missing = missingCards(left, [...state.hand, ...state.bowl]);
      if (missing.length) {
        const needed = Math.max(...missing.map((card) => PAIR_THRESHOLD_GEV[card.flavour]));
        if (state.energy < needed) return { held: ["energy-up"] };
        if (state.energy > needed * 1.08) return { held: ["energy-down"] };
        return { press: ["smash"] };
      }
      const want = hadronContent(left[0]!);
      const count = (cards: readonly { flavour: string; anti: boolean }[], card: { flavour: string; anti: boolean }) => cards.filter((c) => c.flavour === card.flavour && c.anti === card.anti).length;
      const needed = want.find((card) => count(state.bowl, card) < count(want, card));
      if (!needed) return { press: ["combine"] };
      const index = STACKS.findIndex((card) => card.flavour === needed.flavour && card.anti === needed.anti);
      if (state.selected !== index) return { press: [state.selected < index ? "next" : "previous"] };
      return { press: ["add"] };
    };
  }
  const targets = [{ mass: 1836, charge: 1, energy: 0 }, { mass: 4, charge: 2, energy: 0 }, { mass: 1, charge: 1, energy: Math.round(ELECTRON_ENERGY_MEV * 10) / 10 }];

  it("every collider and detective level is won by keyboard", () => {
    ZOO_LEVELS.forEach((entry, level) => {
      const result = runArcadeLevel(particleZoo, level, collector(level), 180);
      won(result, entry.id);
      expect(result.state.mistakes).toBe(0);
    });
    CASES.forEach((entry, index) => {
      const play = keys(particleZoo, (state: ZooState) => {
        for (const name of ["mass", "charge", "energy"] as const) {
          const key = toward(entry.knobs[name], state.detective!.tune.values[name], targets[index]![name]);
          if (key) return key;
        }
        return "smash";
      });
      const result = runArcadeLevel(particleZoo, ZOO_LEVELS.length + index, play, 60);
      won(result, entry.id);
      expect(result.state.detective!.tries).toBe(1);
    });
  });

  it("dragging up on the collider raises the energy; wasting the power, or guessing blind, loses", () => {
    ZOO_LEVELS.forEach((entry, level) => {
      if (entry.power > 12) return;
      const to = { x: RING.x, y: RING.y - Math.log(entry.power / entry.startEnergy) / 0.012, down: true };
      const steps: ArcadePlanStep[] = [{ pointer: { ...RING, down: true }, press: [POINTER_DOWN] }, { pointer: to }, { pointer: { ...to, down: false }, press: [POINTER_UP] }];
      lost(runArcadeLevel(particleZoo, level, () => steps.shift() ?? { press: ["smash"] }, 60), entry.id);
    });
    // Smashing without ever combining, as hard as the power left allows, always runs out.
    ZOO_LEVELS.forEach((entry, level) => {
      let tick = 0;
      const play = (_time: number, state: ZooState): ArcadePlanStep => {
        if ((tick += 1) % 2 === 0) return {};
        const left = entry.power - state.powerUsed;
        if (state.energy > left) return { held: ["energy-down"] };
        if (state.energy < Math.min(12, left) * 0.9) return { held: ["energy-up"] };
        return { press: ["smash"] };
      };
      lost(runArcadeLevel(particleZoo, level, play, 120), entry.id);
    });
    CASES.forEach((entry, index) => {
      expect(judgeCase(entry, entry.start).ok, entry.id).toBe(false);
      lost(runArcadeLevel(particleZoo, ZOO_LEVELS.length + index, keys(particleZoo, () => "smash"), 5), entry.id);
    });
  });
});

describe("Atom Builder", () => {
  /** The level each laser level's single photon lifts the electron to. */
  const LIFTS = [2, 4, 3, 3, 2, 5, 4, 6, 5, 7];
  const ATOMS: readonly Atom[] = [{ protons: 2, neutrons: 2, electrons: 2 }, { protons: 6, neutrons: 7, electrons: 6 }, { protons: 3, neutrons: 4, electrons: 2 }, { protons: 12, neutrons: 12, electrons: 10 }];

  it("every laser level is won with one photon, and every atom is built, by keyboard", () => {
    LASER_LEVELS.forEach((entry, level) => {
      const wavelength = Math.round(calculateTransitionWavelengthNm(1, LIFTS[level]!, 1) * 10) / 10;
      const play = keys(atomBuilder, (state: AtomState) => toward(WAVELENGTH_KNOB, state.laser.tune.values.wavelength, wavelength) ?? (state.laser.photons === 0 ? "fire" : null));
      const result = runArcadeLevel(atomBuilder, level, play, 60);
      won(result, entry.title);
      expect(result.state.laser.photons).toBe(1);
    });
    BUILDS.forEach((entry, index) => {
      const target = ATOMS[index]!;
      expect(judgeAtom(entry, target).ok, entry.id).toBe(true);
      const level = LASER_LEVELS.length + index;
      expect(buildOf(level)).toBe(entry);
      const play = keys(atomBuilder, (state: AtomState) => {
        const { atom, chosen } = state.build!;
        const part = PARTS.findIndex((name) => atom[name] !== target[name]);
        if (part < 0) return "fire";
        if (part !== chosen) return "longer";
        return atom[PARTS[part]!] < target[PARTS[part]!] ? "much-longer" : "much-shorter";
      });
      const result = runArcadeLevel(atomBuilder, level, play, 30);
      won(result, entry.id);
      expect(result.state.build!.tries).toBe(1);
    });
  });

  it("every level is lost by firing or checking without setting anything", () => {
    atomBuilder.levels.forEach((entry, level) => lost(runArcadeLevel(atomBuilder, level, keys(atomBuilder, () => "fire"), 30), entry.title));
  });

  it("tapping a pile adds to it", () => {
    const level = LASER_LEVELS.length;
    const steps: ArcadePlanStep[] = [{ pointer: { x: 640, y: 370, down: true }, press: [POINTER_DOWN] }, { pointer: { x: 640, y: 370, down: false }, press: [POINTER_UP] }];
    const result = runArcadeLevel(atomBuilder, level, () => steps.shift() ?? {}, 1);
    expect(result.state.build!.atom.protons).toBe(1);
  });
});

describe("Atom Disco", () => {
  const shot = (level: number, done: number) => {
    const party = PARTIES[level]!;
    const target = party.targets[Math.min(done, party.targets.length - 1)]!;
    return target === IONISE ? 85 : Math.round(lineFor(party.start, target) * 10) / 10;
  };

  it("every party is lit by keyboard with the exact line colours", () => {
    PARTIES.forEach((party, level) => {
      const play = keys(atomDisco, (state: DiscoState) => toward(WAVELENGTH_KNOB, state.tune.values.wavelength, shot(level, state.done)) ?? "fire");
      const result = runArcadeLevel(atomDisco, level, play, 120);
      won(result, party.title);
      expect(atomDisco.stars(result.state, level, false)).toBe(3);
    });
  });

  it("every party is lost with the starting colour, which passes straight through", () => {
    PARTIES.forEach((party, level) => lost(runArcadeLevel(atomDisco, level, keys(atomDisco, () => "fire"), 5), party.title));
    expect(absorb(1, 85)).toBe(IONISE);
    expect(absorb(2, 550)).toBeNull();
  });
});

describe("Ghost Particle Maze", () => {
  /** The wall, on the knob's steps, that sends about the middle of the wanted number through. */
  function solve(level: number): number {
    const maze = MAZES[level]!;
    const knob = wallKnobs(level).width;
    const wanted = (maze.arrive[0] + maze.arrive[1]) / 2 / GHOSTS_PER_RUN;
    let low = knob.minimum;
    let high = knob.maximum;
    for (let i = 0; i < 60; i += 1) {
      const middle = (low + high) / 2;
      if (passChance(level, middle) > wanted) low = middle;
      else high = middle;
    }
    return Math.round(low / knob.step) * knob.step;
  }

  it("every maze is solved by keyboard", () => {
    MAZES.forEach((maze, level) => {
      const width = solve(level);
      const play = keys(ghostParticleMaze, (state) => toward(wallKnobs(level).width, state.tune.values.width, width) ?? "fire");
      won(runArcadeLevel(ghostParticleMaze, level, play, 60), maze.title);
    });
  });

  it("every maze is lost by firing at the starting wall until the ghosts are gone", () => {
    MAZES.forEach((maze, level) => lost(runArcadeLevel(ghostParticleMaze, level, keys(ghostParticleMaze, () => "fire"), 5), maze.title));
  });
});

describe("Solar Power Plant", () => {
  /** The first lamp setting, longest wavelength first, that charges the robot. */
  function solve(level: number) {
    const knobs = lampKnobs(level);
    for (let wavelength = knobs.wavelength.maximum; wavelength >= knobs.wavelength.minimum; wavelength -= 1) {
      for (let tenth = Math.round(knobs.watts.maximum * 10); tenth >= Math.round(knobs.watts.minimum * 10); tenth -= 1) {
        if (panelOutput(level, wavelength, tenth / 10).charges) return { wavelength, watts: tenth / 10 };
      }
    }
    throw new Error(`no lamp for ${ROBOTS[level]!.title}`);
  }

  it("every robot is charged by keyboard", () => {
    ROBOTS.forEach((robot, level) => {
      const lamp = solve(level);
      const knobs = lampKnobs(level);
      const play = keys(solarPowerPlant, (state) => toward(knobs.wavelength, state.tune.values.wavelength, lamp.wavelength) ?? toward(knobs.watts, state.tune.values.watts, lamp.watts) ?? "shine");
      won(runArcadeLevel(solarPowerPlant, level, play, 60), robot.title);
    });
  });

  it("every robot stays flat under red light, however often it shines", () => {
    ROBOTS.forEach((robot, level) => lost(runArcadeLevel(solarPowerPlant, level, keys(solarPowerPlant, () => "shine"), 5), robot.title));
  });
});
