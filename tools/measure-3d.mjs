// Load-time, offline and frame-rate check for the 3D games (ROADMAP task 274). Needs a production build
// (`npm run build`) and a Chromium binary (CHROME, default /usr/bin/chromium-browser).
//   node tools/measure-3d.mjs [game-id ...]
// Starts its own preview server and emulates a phone: a 390 × 844 screen with the CPU slowed 4×.
//  1. First visit over 4G (9 Mbit/s, 150 ms) with nothing cached: seconds until Play can be pressed (budget 5 s).
//  2. Cached: the same with the service worker installed (budget 2 s).
//  3. Offline: the preview server is stopped, then every game is opened and played for a few seconds.
// Frame rates come from this machine's graphics, not a phone's, so they only catch gross problems. Task 274 still
// needs a real mid-range phone (docs/TESTING.md).
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const PORT = Number(process.env.PORT ?? 4319);
const BASE = `http://localhost:${PORT}`;
const CHROME = process.env.CHROME ?? "/usr/bin/chromium-browser";
const DEBUG = 9336;
const source = readFileSync(new URL("../src/data/games/games3d.ts", import.meta.url), "utf8");
const known = [...source.matchAll(/^  "?([a-z0-9-]+)"?: \{ flagship/gm)].map((match) => match[1]);
const games = process.argv.slice(2).length ? process.argv.slice(2) : [...new Set(known)];
if (!games.length) throw new Error("No 3D games found.");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${DEBUG}`, "--no-first-run", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
const stop = () => {
  server.kill();
  chrome.kill();
};
process.on("exit", stop);

let ws;
for (let i = 0; i < 60 && !ws; i += 1) {
  await wait(200);
  try {
    await fetch(BASE);
    const page = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find((target) => target.type === "page");
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {
    // Still starting.
  }
}
if (!ws) throw new Error("The preview server or Chromium did not start.");
await new Promise((resolve) => ws.addEventListener("open", resolve));
let nextId = 0;
const pending = new Map();
let errors = [];
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
  if (message.method === "Runtime.exceptionThrown") errors.push(String(message.params.exceptionDetails.exception?.description).slice(0, 300));
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    nextId += 1;
    pending.set(nextId, resolve);
    ws.send(JSON.stringify({ id: nextId, method, params }));
  });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const button = (pattern) => `[...document.querySelectorAll('button')].find((b) => ${pattern}.test(b.textContent.trim()) && !b.disabled)`;

/** Opens a game and returns the seconds until its Play button is there, or null after 30 s. */
async function open(game) {
  const started = Date.now();
  await send("Page.navigate", { url: `${BASE}/games/${game}` });
  while (Date.now() - started < 30_000) {
    if (await evaluate(`location.pathname === '/games/${game}' && Boolean(${button("/^(Play|Resume)/")})`)) return (Date.now() - started) / 1000;
    await wait(50);
  }
  return null;
}

const clean = async () => {
  await send("Page.navigate", { url: "about:blank" });
  await send("Storage.clearDataForOrigin", { origin: BASE, storageTypes: "all" });
  await send("Network.clearBrowserCache");
};
const network = (slow) => send("Network.emulateNetworkConditions", { offline: false, latency: slow ? 150 : 0, downloadThroughput: slow ? 9_000_000 / 8 : -1, uploadThroughput: slow ? 3_000_000 / 8 : -1 });

await send("Runtime.enable");
await send("Page.enable");
await send("Network.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Emulation.setCPUThrottlingRate", { rate: 4 });

const failures = [];
const first = {};
await network(true);
for (const game of games) {
  await clean();
  first[game] = await open(game);
  if (first[game] === null || first[game] > 5) failures.push(`${game}: first visit ${first[game] ?? ">30"} s`);
}

// Install the service worker once, with everything it precaches.
await network(false);
await clean();
await send("Page.navigate", { url: BASE });
await wait(1500);
await evaluate("navigator.serviceWorker.ready.then(() => true)");
await wait(8000);
const cached = {};
for (const game of games) {
  cached[game] = await open(game);
  if (cached[game] === null || cached[game] > 2) failures.push(`${game}: cached ${cached[game] ?? ">30"} s`);
}

// Offline: nothing is listening any more.
server.kill();
await wait(800);
if (await fetch(BASE).then(() => true, () => false)) throw new Error("The preview server is still running; offline cannot be checked.");
await send("Network.clearBrowserCache");
const rows = [];
for (const game of games) {
  errors = [];
  const opened = await open(game);
  let frames = null;
  let drawn = false;
  if (opened !== null) {
    await evaluate(`${button("/^(Play|Resume)/")}?.click()`);
    await wait(800);
    await evaluate(`${button("/^(Go|Start)/")}?.click()`);
    await wait(1500);
    frames = await evaluate(`new Promise((resolve) => { let n = 0; const from = performance.now(); const tick = (t) => { n += 1; if (t - from < 3000) requestAnimationFrame(tick); else resolve(n / ((t - from) / 1000)); }; requestAnimationFrame(tick); })`);
    drawn = await evaluate(`Boolean(document.querySelector('.play3d canvas')) && !/cannot (show|run) 3D/i.test(document.body.textContent)`);
  }
  if (opened === null || !drawn || errors.length) failures.push(`${game}: offline ${opened === null ? "did not open" : !drawn ? "did not draw" : errors[0]}`);
  rows.push({ game, opened, drawn, frames });
}

console.log("game              first 4G   cached   offline   frame rate (this machine)");
for (const { game, opened, drawn, frames } of rows) {
  const s = (value) => (value === null ? "  —  " : `${value.toFixed(1)} s`);
  console.log(`${game.padEnd(16)} ${s(first[game]).padStart(8)} ${s(cached[game]).padStart(8)} ${(opened !== null && drawn ? "plays" : "FAILS").padStart(9)}   ${frames === null ? "—" : `${frames.toFixed(0)} fps`}`);
}
if (failures.length) console.log(`\nProblems:\n  ${failures.join("\n  ")}`);
else console.log("\nAll 3D games met the load-time budgets and played offline.");
ws.close();
stop();
process.exit(failures.length ? 1 : 0);
