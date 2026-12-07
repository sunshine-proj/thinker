import { expect, test, type Page } from "@playwright/test";

/**
 * The six flagship games (PRD §5.7, ROADMAP task 328): from the Games hub, win the first level in a real browser,
 * online and with no connection, and keep the result. Desktop plays with the keys; the phone uses the buttons on
 * the screen. Each solution is the one the headless level tests check (tests/play3d).
 */

type Control = readonly [key: string, label: string];

interface Player {
  /** Presses a control `times` times, one simulation step apart. */
  press(control: Control, times?: number): Promise<void>;
  hold(control: Control, milliseconds: number): Promise<void>;
}

/** Two drawn frames: the game reads each press in its own step. */
const frames = (page: Page) => page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

function playerFor(page: Page, touch: boolean): Player {
  const button = (label: string) => page.locator(".play3d").getByRole("button", { name: label, exact: true });
  return {
    async press([key, label], times = 1) {
      for (let i = 0; i < times; i += 1) {
        if (touch) await button(label).click();
        else await page.keyboard.press(key);
        await frames(page);
      }
    },
    async hold([key, label], milliseconds) {
      if (touch) {
        await button(label).hover();
        await page.mouse.down();
        await page.waitForTimeout(milliseconds);
        await page.mouse.up();
      } else {
        await page.keyboard.down(key);
        await page.waitForTimeout(milliseconds);
        await page.keyboard.up(key);
      }
    },
  };
}

const won = (page: Page) => page.getByRole("heading", { level: 2, name: "Level complete!" });

/** In a duel, the message ends "Your turn." only once the other side has fired too. */
const theirTurnIsOver = (page: Page) => expect(page.getByText(/Your turn\.$/).first()).toBeAttached({ timeout: 30_000 });

interface Flagship {
  readonly id: string;
  readonly title: string;
  readonly solve: (player: Player, page: Page) => Promise<void>;
}

const FLAGSHIPS: readonly Flagship[] = [
  {
    id: "mini-golf",
    title: "Mini Golf",
    // Straight at the flag at 2.3 m/s (the putter starts at 1.5 m/s, 0.05 m/s a press).
    solve: async (player) => {
      await player.press(["ArrowUp", "+ Power"], 16);
      await player.press(["Space", "Putt!"]);
    },
  },
  {
    id: "snooker",
    title: "Snooker",
    // The first drill starts aimed at the pot.
    solve: async (player) => {
      await player.press(["Space", "Strike / Done"]);
    },
  },
  {
    id: "tank-duel",
    title: "Tank Duel",
    // 45° at 30 m/s, then 29.5 m/s after the other side has fired.
    solve: async (player, page) => {
      await player.press(["ArrowRight", "+ Power"], 20);
      await player.press(["Space", "Fire!"]);
      await theirTurnIsOver(page);
      await player.press(["ArrowLeft", "− Power"]);
      await player.press(["Space", "Fire!"]);
    },
  },
  {
    id: "rocket-builder",
    title: "Rocket Builder & Launcher",
    // Engine, tank and nose, roll out to the pad, lift off.
    solve: async (player) => {
      const add: Control = ["ArrowUp", "▲ Add part"];
      const next: Control = ["ArrowRight", "Choose ▶"];
      await player.press(add);
      await player.press(next);
      await player.press(add);
      await player.press(next);
      await player.press(add);
      await player.press(["Enter", "Go!"]);
      await player.press(["Enter", "Go!"]);
    },
  },
  {
    id: "magnetic-pull",
    title: "Magnetic Pull",
    // Let the ball go, pull for six seconds (five to seven works), then switch off.
    solve: async (player) => {
      await player.press(["Enter", "Let go"]);
      await player.hold(["Space", "Hold: power"], 6000);
    },
  },
  {
    id: "space-duel",
    title: "Space Duel",
    // Turn 16° (2° a press) and slow the shell from 12 to 7 m/s (0.5 m/s a press); the same shot twice wins.
    solve: async (player, page) => {
      await player.press(["ArrowLeft", "⟲ Turn"], 8);
      await player.press(["ArrowDown", "− Speed"], 10);
      await player.press(["Space", "Fire!"]);
      await theirTurnIsOver(page);
      await player.press(["Space", "Fire!"]);
    },
  },
];

async function installed(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

for (const connection of ["online", "offline"] as const) {
  test.describe(`flagship games ${connection}`, () => {
    for (const game of FLAGSHIPS) {
      test(`${game.title}: opens from the hub, wins level 1 and keeps it`, async ({ page, context, hasTouch }) => {
        test.setTimeout(120_000);
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        if (connection === "offline") {
          await installed(page);
          await context.setOffline(true);
        }

        await page.goto("/games");
        await page.locator(`a[href="/games/${game.id}"]`).first().click();
        await expect(page.getByRole("heading", { level: 1, name: game.title })).toBeVisible();
        await page.getByRole("button", { name: "Play", exact: true }).click();
        await page.getByRole("button", { name: /^(Go!|Go without a guess)$/ }).click();
        await expect(page.locator(".play3d canvas")).toBeVisible();
        await game.solve(playerFor(page, hasTouch), page);
        await expect(won(page)).toBeVisible({ timeout: 60_000 });

        // The result is written just after the screen appears.
        await page.waitForTimeout(700);
        await page.reload();
        await page.getByRole("button", { name: "Level map" }).click();
        await expect(page.getByRole("button", { name: /^Level 2:/ })).toBeEnabled();
        expect(errors).toEqual([]);
        await context.setOffline(false);
      });
    }
  });
}
