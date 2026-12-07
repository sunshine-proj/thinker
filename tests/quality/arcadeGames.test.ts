import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";

/**
 * ROADMAP task 215: a check that applies to every arcade game at once. Winning every level is proven per game (and
 * audited across games by `npm run verify:games`); controls, keyboard reach and the shell are in games3d.test.tsx.
 */
const ROOT = join(__dirname, "../..");

describe("the physics behind every game", () => {
  const physicsTests = readdirSync(join(ROOT, "tests/physics")).map((name) => readFileSync(join(ROOT, "tests/physics", name), "utf8")).join("\n");
  it("comes from src/physics, and every function and constant a game uses there has a physics test", () => {
    const untested: string[] = [];
    for (const game of ARCADE_GAMES) {
      expect(game.engine, game.id).toBe("3d");
      // A game keeps its physics in rules.ts and the modules beside it.
      const folder = join(ROOT, "src/features/games3d", game.id);
      const source = readdirSync(folder).filter((name) => name.endsWith(".ts") && name !== "scene.ts").map((name) => readFileSync(join(folder, name), "utf8")).join("\n");
      const names = [...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*"(?:\.\.\/)+physics\/[^"]*"/g)].flatMap((match) =>
        match[1]!
          .split(",")
          .map((name) => name.trim())
          .filter((name) => name && !name.startsWith("type "))
          .map((name) => name.split(" as ")[0]!.trim()),
      );
      expect(names.length, `${game.id} imports its physics from src/physics`).toBeGreaterThan(0);
      for (const name of names) if (!new RegExp(`\\b${name}\\b`).test(physicsTests)) untested.push(`${game.id}: ${name}`);
    }
    expect(untested).toEqual([]);
  });
});
