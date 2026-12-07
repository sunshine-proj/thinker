import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Updating an installed app (ROADMAP task 327). A small server of its own serves the production build and can
 * then publish a "new version": a marked index.html with a new precache revision, which is what a deploy changes.
 */

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const TYPES: Readonly<Record<string, string>> = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
};

let server: Server;
let origin = "";
let released = false;

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://localhost").pathname.slice(1);
    // Every address without a file extension is a page of the app.
    const file = extname(path) ? path : "index.html";
    let body: Buffer | string;
    try {
      body = readFileSync(join(DIST, file));
    } catch {
      response.writeHead(404).end();
      return;
    }
    if (released && file === "index.html") body = body.toString().replace("<head>", '<head><meta name="release" content="next">');
    if (released && file === "sw.js") body = body.toString().replace(/(url:"index\.html",revision:")[^"]*/, "$1next-release");
    response.writeHead(200, { "Cache-Control": "no-store", "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

test("offers a new version, keeps progress through it and still works offline", async ({ page, context }) => {
  released = false;
  const release = page.locator('meta[name="release"]');
  await page.goto(`${origin}/games/snooker`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  // Win the first drill, so there is progress to keep.
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: /^(Go!|Go without a guess)$/ }).click();
  await page.keyboard.press("Space");
  await expect(page.getByRole("heading", { level: 2, name: "Level complete!" })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(700);

  released = true;
  await page.reload();
  // The learner decides when to update: until then the installed version stays.
  await expect(page.getByText("A new version is available.")).toBeVisible({ timeout: 30_000 });
  await expect(release).toHaveCount(0);
  await page.getByRole("button", { name: "Reload to update" }).click();
  await expect(release).toHaveCount(1, { timeout: 30_000 });

  await context.setOffline(true);
  await page.reload();
  await expect(release).toHaveCount(1);
  await page.getByRole("button", { name: "Level map" }).click();
  await expect(page.getByRole("button", { name: /^Level 2:/ })).toBeEnabled();
  await context.setOffline(false);
});
