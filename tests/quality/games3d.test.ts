import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { ARCADE_TITLES } from "../../src/data/games/arcadeTitles";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { GAMES_3D } from "../../src/data/games/games3d";
import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { CAMERA_KEYS } from "../../src/game-engine/play3d/Game3DPage";

/** ROADMAP tasks 230 and 231: rules that every 3D game must keep (PRD §5.2, §5.5, §5.9). */
const ROOT = join(__dirname, "../..");
const sources = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");

describe("every 3D game", () => {
  const entries = ARCADE_GAMES.filter((game) => game.engine === "3d");

  it("is registered for loading and for offline play", () => {
    const ids = entries.map((game) => game.id).sort();
    expect(Object.keys(GAME_3D_LOADERS).sort()).toEqual(ids);
    expect(Object.keys(GAMES_3D).sort()).toEqual(ids);
  });

  it("never asks for a typed value or a parameter slider", () => {
    const files = [...sources("src/game-engine/play3d"), ...sources("src/features/games3d")];
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      expect(read(file), file).not.toMatch(/type=["']?(number|range|text)\b|RangeControl|<textarea/);
    }
  });

  it("keeps rules and physics free of Three.js, so levels play headlessly", () => {
    for (const game of entries) {
      for (const name of readdirSync(join(ROOT, "src/features/games3d", game.id)).filter((file) => !["scene.ts", "index.ts"].includes(file))) {
        expect(read(`src/features/games3d/${game.id}/${name}`), name).not.toMatch(/from "three"|\/three\//);
      }
    }
  });

  it("has at least ten levels, a key for every action and leaves the shell's keys alone", async () => {
    for (const game of entries) {
      const { definition } = await GAME_3D_LOADERS[game.id]!();
      expect(definition).toMatchObject({ id: game.id, title: game.title, worldId: game.worldId, host: game.host });
      // A title is kept once: in the world catalog if the game is listed there, else in the small title index.
      if (!PHYSICS_WORLDS.some((world) => world.entries.some((entry) => entry.id === game.id))) expect(ARCADE_TITLES[game.id]).toBe(game.title);
      expect(findCatalogEntry(game.id)).toMatchObject({ title: game.title, path: game.path });
      expect(definition.levels).toHaveLength(game.levelCount);
      expect(definition.levels.length).toBeGreaterThanOrEqual(10);
      const keys = definition.actions.flatMap((action) => action.keys);
      expect(definition.actions.every((action) => action.keys.length > 0)).toBe(true);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.filter((key) => ["Escape", "p", "P", ...Object.keys(CAMERA_KEYS), ...Object.keys(CAMERA_KEYS).map((k) => k.toUpperCase())].includes(key))).toEqual([]);
      expect(definition.science.assumptions.length).toBeGreaterThan(40);
    }
  });

  it("keeps Three.js out of everything but the engine and the scenes", () => {
    const allowed = /^src\/(game-engine\/play3d\/three\/|features\/games3d\/[^/]+\/scene)/;
    for (const file of sources("src").filter((name) => /\.tsx?$/.test(name) && !allowed.test(name))) {
      expect(read(file), file).not.toMatch(/from "three(\/[^"]*)?"/);
    }
  });
});
