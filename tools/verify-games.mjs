// Game audit (ROADMAP task 215): runs the game tests with every headless arcade run recorded, then checks that
// every level of every arcade game is won by a keyboard-only plan and that every game can be lost.
//   npm run verify:games
// The 40 games adapted from live games (arcadeFromLive) are checked in tests/quality/arcadeGames.test.ts instead:
// their levers reach every value from the keyboard, and their levels are won in tests/games/liveGames and
// playgroundGames* through the games' own physics.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const log = join(mkdtempSync(join(tmpdir(), "arcade-audit-")), "runs.jsonl");
writeFileSync(log, "");
execFileSync("npx", ["vitest", "run", "tests/games", "tests/game-engine", "tests/features", "tests/play3d"], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, ARCADE_AUDIT: log } });

const runs = readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
const games = new Map();
for (const run of runs) {
  if (run.adapted) continue;
  const game = games.get(run.game) ?? { levels: run.levels, keyboardWins: new Set(), wins: new Set(), losses: new Set() };
  if (run.status === "won") {
    game.wins.add(run.level);
    if (!run.pointer) game.keyboardWins.add(run.level);
  }
  if (run.status === "lost") game.losses.add(run.level);
  games.set(run.game, game);
}

const failures = [];
const rows = [...games.entries()].sort(([a], [b]) => a.localeCompare(b));
for (const [id, game] of rows) {
  const missing = Array.from({ length: game.levels }, (_, level) => level).filter((level) => !game.keyboardWins.has(level));
  const line = `${id.padEnd(26)} levels ${String(game.levels).padStart(2)}  won ${String(game.wins.size).padStart(2)}  keyboard-only ${String(game.keyboardWins.size).padStart(2)}  lost on ${game.losses.size} level(s)`;
  console.log(line);
  if (missing.length) failures.push(`${id}: no keyboard-only win for level ${missing.map((level) => level + 1).join(", ")}`);
  if (game.losses.size === 0) failures.push(`${id}: no test loses a level`);
}
console.log(`${rows.length} arcade games audited from ${runs.length} recorded runs (the adapted live games are checked in tests/quality/arcadeGames.test.ts).`);
if (rows.length < 30) failures.push(`only ${rows.length} games were recorded; is the audit mock in tests/setup.ts active?`);
if (failures.length) {
  console.error("Game audit failed:\n - " + failures.join("\n - "));
  process.exit(1);
}
console.log("Game audit passed.");
