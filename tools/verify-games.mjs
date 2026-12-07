// Game audit (ROADMAP task 215): runs the game tests with every headless run recorded, then checks that
// every level of every game is won by a keyboard-only plan and that every game can be lost.
//   npm run verify:games
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const log = join(mkdtempSync(join(tmpdir(), "arcade-audit-")), "runs.jsonl");
writeFileSync(log, "");
execFileSync("npx", ["vitest", "run", "tests/games", "tests/game-engine", "tests/features", "tests/play3d"], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, ARCADE_AUDIT: log } });

const runs = readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
const games = new Map();
for (const run of runs) {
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
console.log(`${rows.length} games audited from ${runs.length} recorded runs.`);
const folders = readdirSync(new URL("../src/features/games3d/", import.meta.url), { withFileTypes: true }).filter((item) => item.isDirectory()).map((item) => item.name);
const unaudited = folders.filter((id) => !games.has(id));
if (unaudited.length) failures.push(`no recorded run for ${unaudited.join(", ")}; is the game tested, and the audit mock in tests/setup.ts active?`);
if (failures.length) {
  console.error("Game audit failed:\n - " + failures.join("\n - "));
  process.exit(1);
}
console.log("Game audit passed.");
