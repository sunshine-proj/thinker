import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { ARCADE_GAMES, LIVE_ARCADE_SOURCES, liveArcadeId } from "../../src/data/games/arcadeCatalog";
import { ARCADE_GAME_LOADERS } from "../../src/features/arcade-games/loaders";
import { findLiveGameFor } from "../../src/features/live-games";
import { PLAYGROUND_GAME_LOADERS } from "../../src/features/playground-games/loaders";
import type { ArcadeGameDefinition, ArcadeInput } from "../../src/game-engine/arcade/arcadeTypes";
import { arcadeFromLive, leversOf, type LiveArcadeState } from "../../src/game-engine/arcade/fromLive";
import type { LiveGameDefinition } from "../../src/game-engine/live/liveTypes";
import { recordingContext } from "../helpers/recordingCanvas";

/**
 * ROADMAP task 215: quality checks that apply to every arcade game at once. Winning every level is proven
 * per game in tests/games (and audited across games by `npm run verify:games`); these checks cover what can
 * be stated generally: controls, keyboard reach, reduced motion, failure states and the physics behind them.
 */

const ROOT = join(__dirname, "../..");
const idle: ArcadeInput = { pointer: null, held: new Set(), pressed: new Set(), guess: null };
// oxlint-disable-next-line typescript/no-explicit-any
type AnyArcade = ArcadeGameDefinition<any>;
// oxlint-disable-next-line typescript/no-explicit-any
type AnyLive = LiveGameDefinition<any>;

/** The 2D arcade games; the 3D games have their own checks in games3d.test.tsx. */
const FLAT_GAMES = ARCADE_GAMES.filter((game) => !game.engine);
const loadAll = async (): Promise<AnyArcade[]> => Promise.all(FLAT_GAMES.map((game) => ARCADE_GAME_LOADERS[game.id]!()));
const liveOf = async (source: (typeof LIVE_ARCADE_SOURCES)[number]): Promise<AnyLive> =>
  (source.flagship ? findLiveGameFor(source.baseId) : await PLAYGROUND_GAME_LOADERS[source.baseId]!()) as AnyLive;

/** Games with no way to lose: open-ended puzzles where a wrong try only costs stars. */
const NO_FAILURE_STATE = new Set([
  "paper-plane-contest",
  "fossil-detective",
  "star-furnace",
]);

describe("controls of every arcade game", () => {
  it("give every action a key, never the shell's pause keys, and never one key to two actions", async () => {
    const games = await loadAll();
    expect(games).toHaveLength(FLAT_GAMES.length);
    for (const game of games) {
      const keys = game.actions.flatMap((action) => action.keys);
      expect(game.actions.every((action) => action.keys.length > 0), game.id).toBe(true);
      expect(keys.filter((key) => ["Escape", "p", "P"].includes(key)), game.id).toEqual([]);
      expect(new Set(keys).size, `${game.id} binds a key twice`).toBe(keys.length);
      expect(game.howToPlay.length, game.id).toBeGreaterThan(20);
      if (game.guess) expect(game.guess.start, `${game.id} keyboard guess marker`).toBeTruthy();
    }
  });

  it("let a keyboard reach every value of every lever in the adapted games, one step per key press", async () => {
    for (const source of LIVE_ARCADE_SOURCES) {
      const live = await liveOf(source);
      const profile = { id: liveArcadeId(source), title: live.title, host: "pip" as const, theme: "day" as const, music: "sunny" as const };
      const arcade = arcadeFromLive(live, profile);
      for (let level = 0; level < live.levels.length; level += 1) {
        leversOf(live, profile, level).forEach((lever, i) => {
          const { slider } = lever;
          const tap = (state: LiveArcadeState<unknown>, id: string) => arcade.step(arcade.step(state, { ...idle, held: new Set([id]) }, arcade.timing.fixedTimeStepSeconds, level), idle, arcade.timing.fixedTimeStepSeconds, level);
          let state = arcade.create(level);
          const start = state.values[slider.key]!;
          // The lever starts on one of its own steps (otherwise the first touch would jump).
          const offGrid = Math.abs((start - slider.minimum) / slider.step - Math.round((start - slider.minimum) / slider.step));
          expect(offGrid, `${source.baseId}@${level} ${slider.key} starts between steps`).toBeLessThan(1e-6);
          for (const [id, sign] of [[`lever-${i}-up`, 1], [`lever-${i}-down`, -1]] as const) {
            state = arcade.create(level);
            const edge = sign > 0 ? slider.maximum : slider.minimum;
            const expected = Math.min(slider.maximum, Math.max(slider.minimum, start + sign * slider.step));
            state = tap(state, id);
            expect(state.values[slider.key], `${source.baseId}@${level} ${slider.key} ${id}`).toBeCloseTo(expected, 6);
            // Enough presses reach the end of the lever and stop there.
            const presses = Math.ceil(Math.abs(edge - start) / slider.step) + 1;
            for (let n = 1; n < Math.min(presses, 400); n += 1) state = tap(state, id);
            if (presses < 400) expect(state.values[slider.key], `${source.baseId}@${level} ${slider.key} end`).toBeCloseTo(edge, 6);
          }
        });
      }
    }
  }, 60_000);
});

describe("reduced motion", () => {
  it("stops every decorative animation: the same moment draws the same picture at any clock time", async () => {
    for (const game of await loadAll()) {
      const held = new Set(game.actions.filter((action) => action.hold).map((action) => action.id));
      for (let level = 0; level < game.levels.length; level += 1) {
        let state = game.create(level);
        for (const steps of [1, 40, 200]) {
          for (let i = 0; i < steps; i += 1) state = game.step(state, { ...idle, held }, game.timing.fixedTimeStepSeconds, level);
          const early = recordingContext();
          const late = recordingContext();
          game.draw(early.context, state, idle, { time: 0.37, reducedMotion: true }, level);
          game.draw(late.context, state, idle, { time: 2.71, reducedMotion: true }, level);
          const first = early.log.findIndex((line, index) => line !== late.log[index]);
          expect(first === -1 && early.log.length === late.log.length, `${game.id}@${level}: ${early.log[first]} → ${late.log[first]}`).toBe(true);
        }
      }
    }
  }, 60_000);
});

describe("failure states of the adapted games", () => {
  /**
   * Plays a level with simple strategies (levers at their start, minimum or maximum, one at a time; nothing,
   * each action, each pair of actions or everything pressed every half second, or a hold action held) until
   * it is lost.
   */
  function canLose(game: AnyLive, level: number): boolean {
    const sliders = game.sliders(level);
    const settings = [Object.fromEntries(sliders.map((s) => [s.key, s.initial]))];
    for (const pick of ["minimum", "maximum"] as const) settings.push(Object.fromEntries(sliders.map((s) => [s.key, s[pick]])));
    sliders.forEach((slider, i) => {
      for (const pick of ["minimum", "maximum"] as const) settings.push(Object.fromEntries(sliders.map((s, j) => [s.key, j === i ? slider[pick] : s.initial])));
    });
    const taps = game.actions.filter((action) => !action.hold).map((action) => action.id);
    const patterns: { held: string[]; every: string[] }[] = [{ held: [], every: [] }, { held: [], every: taps }];
    for (const action of game.actions) patterns.push(action.hold ? { held: [action.id], every: [] } : { held: [], every: [action.id] });
    taps.forEach((a, i) => taps.slice(i + 1).forEach((b) => patterns.push({ held: [], every: [a, b] })));
    const dt = game.timing.fixedTimeStepSeconds;
    // About 150 s of play on the screen, whatever the game's time scale.
    const steps = Math.ceil((150 * (game.timing.timeScale ?? 1)) / dt);
    const every = Math.max(1, Math.round((0.5 * (game.timing.timeScale ?? 1)) / dt));
    for (const values of settings) {
      for (const pattern of patterns) {
        let state = game.create(level);
        for (let i = 0; i < steps; i += 1) {
          state = game.step(state, { values, held: new Set(pattern.held), pressed: new Set(i % every === 0 ? pattern.every : []) }, dt, level);
          const status = game.verdict(state, level).status;
          if (status === "lost") return true;
          if (status === "won") break;
        }
      }
    }
    return false;
  }

  it("can be lost, unless the game is an open-ended puzzle with no way to lose", async () => {
    for (const source of LIVE_ARCADE_SOURCES) {
      const game = await liveOf(source);
      const file = readFileSync(join(ROOT, sourceFileOf(source)), "utf8");
      if (NO_FAILURE_STATE.has(source.baseId)) {
        expect(file, `${source.baseId} has no lost verdict`).not.toMatch(/status: "lost"/);
        continue;
      }
      expect(file, source.baseId).toMatch(/status: "lost"/);
      const lostOn = game.levels.map((_, level) => level).filter((level) => canLose(game, level));
      expect(lostOn.length, `${source.baseId} can be lost`).toBeGreaterThan(0);
    }
  }, 120_000);
});

/** Source file of an adapted game (tests read it to find the physics it imports). */
function sourceFileOf(source: (typeof LIVE_ARCADE_SOURCES)[number]): string {
  if (source.flagship) {
    const file = readdirSync(join(ROOT, "src/features/live-games")).find((name) => readFileSync(join(ROOT, "src/features/live-games", name), "utf8").includes(`relatedGameId: "${source.baseId}"`));
    return `src/features/live-games/${file}`;
  }
  const camel = source.baseId.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
  const file = readdirSync(join(ROOT, "src/features/playground-games")).find((name) => name.startsWith(`${camel}.`));
  return `src/features/playground-games/${file}`;
}

describe("the physics behind every game", () => {
  const physicsTests = readdirSync(join(ROOT, "tests/physics")).map((name) => readFileSync(join(ROOT, "tests/physics", name), "utf8")).join("\n");
  const gameFiles = [
    ...ARCADE_GAMES.filter((game) => !LIVE_ARCADE_SOURCES.some((source) => liveArcadeId(source) === game.id)).map((game) => {
      if (game.engine === "3d") return `src/features/games3d/${game.id}/game.ts`;
      const camel = game.id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
      return `src/features/arcade-games/${camel}.ts`;
    }),
    ...LIVE_ARCADE_SOURCES.map(sourceFileOf),
  ];

  it("comes from src/physics, and every function and constant a game uses there has a physics test", () => {
    expect(gameFiles).toHaveLength(ARCADE_GAMES.length);
    const untested: string[] = [];
    for (const file of gameFiles) {
      // A 3D game made from stage rules keeps its physics in rules.ts and the modules beside it, not in game.ts.
      const folder = join(ROOT, dirname(file));
      const parts = file.endsWith("game.ts") ? readdirSync(folder).filter((name) => name.endsWith(".ts") && name !== "scene.ts").map((name) => join(folder, name)) : [join(ROOT, file)];
      const source = parts.map((path) => readFileSync(path, "utf8")).join("\n");
      const names = [...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*"(?:\.\.\/)+physics\/[^"]*"/g)].flatMap((match) =>
        match[1]!
          .split(",")
          .map((name) => name.trim())
          .filter((name) => name && !name.startsWith("type "))
          .map((name) => name.split(" as ")[0]!.trim()),
      );
      expect(names.length, `${file} imports its physics from src/physics`).toBeGreaterThan(0);
      for (const name of names) if (!new RegExp(`\\b${name}\\b`).test(physicsTests)) untested.push(`${file}: ${name}`);
    }
    expect(untested).toEqual([]);
  });
});
