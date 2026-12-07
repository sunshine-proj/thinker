import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";

/**
 * What jsdom cannot check (ROADMAP task 326): real colours and real layout. axe runs with its contrast rule on one
 * page of each kind, and a game is laid out on a phone held both ways.
 */

const AXE = fileURLToPath(new URL("../node_modules/axe-core/axe.min.js", import.meta.url));
const PAGES = ["/", "/games", "/worlds", "/experiments/electron-trajectory", "/challenges", "/thought-experiments/gravity-doubles", "/knowledge/ohms-law", "/achievements", "/profile", "/games/snooker"];

async function violations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const { axe } = window as unknown as { axe: { run(node: Document): Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } };
    return (await axe.run(document)).violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
  });
}

test("pages have readable colours and named controls", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await violations(page), path).toEqual([]);
  }
});

for (const [held, viewport] of [["upright", { width: 390, height: 844 }], ["sideways", { width: 667, height: 375 }]] as const) {
  test(`a game on a small phone held ${held} keeps every control on screen`, async ({ page, hasTouch }) => {
    test.skip(!hasTouch, "a phone layout");
    await page.setViewportSize(viewport);
    await page.goto("/games/bottle-band");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    // A flat stage suggests turning an upright phone, and says nothing once turned.
    await expect(page.getByText("Turn your phone sideways")).toBeVisible({ visible: held === "upright" });
    await page.getByRole("button", { name: "Go!" }).click();
    for (const name of ["Less", "More", "Listen", "Check", "Pause"]) await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
    const stage = (await page.locator(".play3d-stage").boundingBox())!;
    // Sideways, the game takes the whole screen.
    if (held === "sideways") expect(stage).toMatchObject({ x: 0, y: 0, width: viewport.width, height: viewport.height });
    expect(await violations(page)).toEqual([]);
  });
}
