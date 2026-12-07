import { expect, test } from "@playwright/test";

test.describe("installable PWA", () => {
  test("serves a manifest with icons and registers a service worker", async ({ page, request }) => {
    await page.goto("/");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBeTruthy();
    const manifest = await (await request.get(href!)).json();
    expect(manifest.name).toBe("Physics Playground");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === "512x512")).toBe(true);
    const registered = await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state ?? null);
    expect(["activated", "activating"]).toContain(registered);
  });
});

test.describe("offline", () => {
  test("navigates between pages and plays a game with no connection", async ({ page, context }) => {
    await page.goto("/");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Reload once so the page is controlled by the service worker.
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/worlds");
    await expect(page.getByRole("heading", { level: 1, name: "Physics Worlds" })).toBeVisible();
    await page.goto("/games/tennis-physics");
    await expect(page.getByRole("heading", { level: 1, name: "Tennis Physics" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: /offline/i })).toBeVisible();
    await page.goto("/knowledge/ohms-law");
    await expect(page.getByRole("heading", { level: 1, name: "Ohm's law" })).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe("progress", () => {
  test("keeps a won level across a reload", async ({ page }) => {
    await page.goto("/games/egg-crash-buddies");
    await page.getByRole("button", { name: "Play" }).click();
    await page.getByRole("button", { name: "Go without a guess" }).click();
    // The first test is won with a seatbelt (key 2); Space crashes the car.
    await page.keyboard.press("2");
    await page.keyboard.press("Space");
    await expect(page.getByRole("heading", { level: 2, name: "Level complete!" })).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(700);
    await page.reload();
    await page.getByRole("button", { name: "Level map" }).click();
    await expect(page.getByRole("button", { name: /^Level 2:/ })).toBeEnabled();
  });

  test("keeps a thought-experiment prediction across reloads", async ({ page }) => {
    await page.goto("/thought-experiments/gravity-doubles");
    await page.getByRole("radio", { name: /About 71 %/ }).check();
    await page.getByRole("button", { name: "Lock in my prediction" }).click();
    await expect(page.getByText(/Prediction recorded/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Your prediction matched the result/)).toBeVisible();
  });
});

test.describe("a game on a phone-sized screen", () => {
  test("opens Basketball Challenge in 3D with its shoot button and no sideways scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/worlds/everyday/basketball-challenge/live");
    await expect(page.getByRole("heading", { level: 1, name: "Basketball Challenge" })).toBeVisible();
    await page.getByRole("button", { name: "Play" }).click();
    await page.getByRole("button", { name: "Go!" }).click();
    await expect(page.getByRole("button", { name: "Shoot!" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

test.describe("arcade game offline", () => {
  test("opens the Games hub and wins a level with the keyboard while offline (ROADMAP task 217)", async ({ page, context }) => {
    await page.goto("/");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

    await context.setOffline(true);
    await page.goto("/games");
    await expect(page.getByRole("heading", { level: 1, name: "Games" })).toBeVisible();
    await page.goto("/games/light-up-the-city");
    await expect(page.getByRole("heading", { level: 1, name: "Light Up the City" })).toBeVisible();
    await page.getByRole("button", { name: "Play" }).click();
    await page.getByRole("button", { name: "Go!" }).click();
    // Town 1 starts as one string of four and needs one house per street: ← takes one off per press, Space switches on.
    for (const perStreet of [3, 2, 1]) {
      await page.keyboard.press("ArrowLeft");
      await expect(page.getByText(`12 V · ${perStreet} to a street`)).toBeVisible();
    }
    await page.keyboard.press("Space");
    await expect(page.getByRole("heading", { level: 2, name: "Level complete!" })).toBeVisible();
    await context.setOffline(false);
  });
});
