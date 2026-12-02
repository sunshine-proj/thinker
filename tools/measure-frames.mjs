// Frame-rate check for the arcade games (ROADMAP task 216). Needs a production build served by
// `npx vite preview --port 4317` and a Chromium binary (CHROME, default /usr/bin/chromium-browser).
//   node tools/measure-frames.mjs [game-id ...]
// Emulates a mid-range phone: a 390 × 844 screen at 3× pixel ratio with the CPU slowed 4×, plays level 1 of
// each game for a few seconds while pressing its main key (so particles fly), and reports the median frame
// rate, the slowest 5 % of frames and whether the shell switched to low detail. Headless Chromium draws the
// canvas in software, so this is a stand-in for a real phone, not a replacement for one (docs/TESTING.md).
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:4317";
const CHROME = process.env.CHROME ?? "/usr/bin/chromium-browser";
const SECONDS = Number(process.env.SECONDS ?? 5);
const catalog = readFileSync(new URL("../src/data/games/arcadeTitles.ts", import.meta.url), "utf8");
const sources = readFileSync(new URL("../src/data/games/arcadeCatalog.ts", import.meta.url), "utf8");
const adapted = [...sources.matchAll(/\{ baseId: "([a-z0-9-]+)"(, flagship: true)?/g)].map((match) => (match[2] ? `${match[1]}-arcade` : match[1]));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : [...new Set([...[...catalog.matchAll(/"([a-z0-9-]+)":/g)].map((match) => match[1]), ...adapted])];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9335", "--no-first-run", "--disable-gpu", "--window-size=390,844", "about:blank"], { stdio: "ignore" });
let ws;
for (let i = 0; i < 50 && !ws; i += 1) {
  await wait(200);
  try {
    const page = (await (await fetch("http://127.0.0.1:9335/json")).json()).find((target) => target.type === "page");
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {
    // Chromium is still starting.
  }
}
await new Promise((resolve) => ws.addEventListener("open", resolve));
let nextId = 0;
const pending = new Map();
const errors = [];
ws.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
  if (message.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(message.params.exceptionDetails).slice(0, 300));
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    nextId += 1;
    pending.set(nextId, resolve);
    ws.send(JSON.stringify({ id: nextId, method, params }));
  });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const key = async (type, keyName) => send("Input.dispatchKeyEvent", { type, key: keyName, code: keyName === " " ? "Space" : keyName, windowsVirtualKeyCode: keyName === " " ? 32 : 13 });

await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE ?? 4) });
// Start clean: no service worker or stored data from an earlier build.
await send("Page.navigate", { url: BASE });
await wait(1500);
await evaluate(`navigator.serviceWorker.getRegistrations().then((list) => Promise.all(list.map((r) => r.unregister())))`);
await send("Storage.clearDataForOrigin", { origin: BASE, storageTypes: "all" });

const rows = [];
for (const game of ids) {
  await send("Page.navigate", { url: `${BASE}/games/${game}` });
  await wait(2500);
  await evaluate(`document.querySelector('.arcade-button--go')?.click()`);
  await wait(500);
  await evaluate(`document.querySelector('.arcade-button--go')?.click()`);
  await wait(800);
  await evaluate(`(() => { window.__frames = []; const tick = (t) => { window.__frames.push(t); if (window.__frames.length < 2000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
  for (let t = 0; t < SECONDS * 2; t += 1) {
    const main = t % 2 === 0 ? " " : "Enter";
    await key("keyDown", main);
    await wait(120);
    await key("keyUp", main);
    await wait(380);
  }
  const result = await evaluate(`(() => {
    const f = window.__frames;
    const gaps = f.slice(1).map((t, i) => t - f[i]).sort((a, b) => a - b);
    const canvas = document.querySelector('.arcade-stage canvas');
    return { frames: f.length, median: gaps[Math.floor(gaps.length / 2)], p95: gaps[Math.floor(gaps.length * 0.95)], low: canvas ? canvas.width <= Math.ceil(canvas.clientWidth) : null };
  })()`);
  rows.push({ game, ...result });
  console.log(`${game.padEnd(28)} ${(1000 / result.median).toFixed(0).padStart(3)} fps median  ${result.p95.toFixed(0).padStart(4)} ms slowest 5 %  ${result.low ? "low detail" : "full detail"}`);
}
const slow = rows.filter((row) => 1000 / row.median < 55);
console.log(`${rows.length} games; ${slow.length} below 55 fps median: ${slow.map((row) => row.game).join(", ") || "none"}; ${rows.filter((row) => row.low).length} switched to low detail.`);
if (errors.length) console.log(`page errors: ${errors.length}\n${errors.slice(0, 5).join("\n")}`);
ws.close();
chrome.kill();
process.exit(0);
