// Checks the production build against size budgets so the first visit stays fast on a phone.
// Run after `npm run build`:  npm run verify:performance
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dist = new URL("../dist/assets/", import.meta.url).pathname;
const KB = 1024;
const budgets = {
  entryScriptGzip: 130 * KB, // the shell, router, store and shared physics: everything a first visit downloads
  largestPageChunkGzip: 60 * KB, // any single lazily loaded page, and each game's own code
  stylesheetGzip: 20 * KB,
  // PRD §5.9, 3D games.
  engineAndShell3dGzip: 200 * KB, // Three.js and the 3D game shell: downloaded once, when a 3D game opens
  assets3dBytes: 1.5 * KB * KB, // one 3D game's models, textures and sounds, as stored
};

const files = readdirSync(dist).map((name) => ({ name, gzip: gzipSync(readFileSync(join(dist, name))).length }));
const scripts = files.filter((file) => file.name.endsWith(".js"));
const entry = scripts.find((file) => file.name.startsWith("index-"));

// A first visit downloads the entry and every chunk it imports statically (Rollup moves shared code into
// such chunks), so the entry budget counts all of them. Dynamic import() targets are lazily loaded pages.
function staticClosure(start) {
  const seen = new Set();
  const stack = [start];
  while (stack.length > 0) {
    const name = stack.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    const source = readFileSync(join(dist, name), "utf8");
    for (const match of source.matchAll(/(?:\bfrom|\bimport)\s*["']\.\/([\w.-]+\.js)["']/g)) stack.push(match[1]);
  }
  return seen;
}
const startup = entry ? staticClosure(entry.name) : new Set();
const startupGzip = scripts.filter((file) => startup.has(file.name)).reduce((sum, file) => sum + file.gzip, 0);
const isEngine = (name) => name.startsWith("engine3d-");
const pages = scripts.filter((file) => !startup.has(file.name) && !isEngine(file.name) && !file.name.startsWith("workbox") && !file.name.startsWith("virtual_pwa"));
const largestPage = pages.reduce((best, file) => (file.gzip > best.gzip ? file : best), { name: "none", gzip: 0 });
const failures = [];
const gzipOf = new Map(scripts.map((file) => [file.name, file.gzip]));
const chunkOf = (base) => scripts.find((file) => file.name.startsWith(`${base}-`))?.name;
const source = new URL("../src/features/", import.meta.url).pathname;
const report = (label, size, budget) => {
  const line = `${label}: ${(size / KB).toFixed(1)} kB (budget ${(budget / KB).toFixed(0)} kB)`;
  console.log(line);
  if (size > budget) failures.push(line);
};
const stylesheet = files.find((file) => file.name.endsWith(".css"));

if (!entry) failures.push("entry chunk not found");
else report(`first-visit scripts (${[...startup].join(", ")})`, startupGzip, budgets.entryScriptGzip);
report(`largest page chunk ${largestPage.name}`, largestPage.gzip, budgets.largestPageChunkGzip);
// 3D games: the engine and shell together, then what each game adds to them.
const engine = scripts.find((file) => isEngine(file.name));
const shell3d = chunkOf("Game3DPage");
if (!engine || !shell3d) failures.push("the 3D engine or shell has no chunk of its own");
for (const name of startup) if (readFileSync(join(dist, name), "utf8").includes("WebGLRenderer")) failures.push(`the first visit includes the 3D engine (${name})`);
for (const file of scripts) if (!isEngine(file.name) && readFileSync(join(dist, file.name), "utf8").includes("THREE.WebGLRenderer")) failures.push(`Three.js leaked outside the engine chunk into ${file.name}`);
const shellClosure = new Set([...(shell3d ? staticClosure(shell3d) : []), ...(engine ? staticClosure(engine.name) : []), ...staticClosure(chunkOf("GameRoute"))]);
const sizeOf = (names) => [...names].filter((name) => !startup.has(name)).reduce((sum, name) => sum + gzipOf.get(name), 0);
report("3D engine and game shell", sizeOf(shellClosure), budgets.engineAndShell3dGzip);
const games3d = readdirSync(join(source, "games3d"), { withFileTypes: true }).filter((item) => item.isDirectory()).map((item) => item.name);
// A guard against the search for games silently finding nothing.
if (games3d.length < 80) failures.push(`only ${games3d.length} games found`);
for (const id of games3d) {
  const chunk = chunkOf(id);
  if (!chunk) {
    failures.push(`no chunk of its own for the 3D game ${id}`);
    continue;
  }
  report(`3D game ${id}, own code`, sizeOf([...staticClosure(chunk)].filter((name) => !shellClosure.has(name))), budgets.largestPageChunkGzip);
  const folder = new URL(`../dist/game-assets/${id}/`, import.meta.url).pathname;
  const stored = existsSync(folder) ? readdirSync(folder, { recursive: true }).map((name) => statSync(join(folder, name))).filter((stat) => stat.isFile()) : [];
  report(`3D game ${id}, files`, stored.reduce((sum, stat) => sum + stat.size, 0), budgets.assets3dBytes);
}
if (stylesheet) report(`stylesheet ${stylesheet.name}`, stylesheet.gzip, budgets.stylesheetGzip);
console.log(`${pages.length} lazily loaded page chunks`);
if (pages.length < 20) failures.push("pages are not code-split (fewer than 20 lazy chunks)");

if (failures.length > 0) {
  console.error("Performance budget exceeded:\n - " + failures.join("\n - "));
  process.exit(1);
}
console.log("Performance budgets met.");
