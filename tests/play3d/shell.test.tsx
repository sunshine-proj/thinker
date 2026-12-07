import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";
import { router } from "../../src/app/router";
import { Game3DPage } from "../../src/game-engine/play3d/Game3DPage";
import type { FrameView, GameModule3D, GameView } from "../../src/game-engine/play3d/types";
import { miniGolf, type GolfState } from "../../src/features/games3d/mini-golf/game";
import { useProgressStore } from "../../src/store/progressStore";
import { progressRepository } from "../../src/store/progressStore";
import { snooker, type SnookerState } from "../../src/features/games3d/snooker/game";

/** A stand-in for the Three.js view, so the shell runs without WebGL. */
function fakeModule() {
  const frames: FrameView<GolfState>[] = [];
  const dispose = vi.fn();
  const view: GameView<GolfState> = {
    render: (frame) => void frames.push(frame),
    groundPoint: (x, y) => ({ x: 4.8 + x * 4, y: 2.9 - y * 2 }),
    screenPoint: () => ({ x: 0, y: 0 }),
    resize: () => undefined,
    setQuality: () => undefined,
    dispose,
  };
  const module: GameModule3D<GolfState> = { definition: miniGolf, createView: () => view };
  return { module, frames, dispose };
}

const open = (module: GameModule3D<GolfState>) => {
  const memory = createMemoryRouter([{ path: "/", element: <Game3DPage graphics module={module} /> }]);
  return render(<RouterProvider router={memory} />);
};
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const key = (value: string) => fireEvent.keyDown(window, { key: value });

describe("3D game shell", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("goes from the title to playing in two taps, plays by keyboard, pauses and cleans up", async () => {
    const { module, frames, dispose } = fakeModule();
    const { unmount } = open(module);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("heading", { name: "Straight shot" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Go without a guess" }));
    await wait(80);
    expect(screen.getByText(/Press the ball, drag back/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Putt!" })).toBeTruthy();
    key(" ");
    await wait(250);
    expect(frames.at(-1)!.current.strokes).toBe(1);
    key("p");
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Paused" })).toBeTruthy());
    expect(screen.getByRole("combobox", { name: "Graphics" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Ball colour" })).toBeTruthy();
    unmount();
    expect(dispose).toHaveBeenCalled();
  });

  it("places a guess with the arrow keys and shows the science view read-only", async () => {
    const { module, frames } = fakeModule();
    open(module);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    key("ArrowRight");
    await wait(60);
    expect(frames.at(-1)!.guess!.x).toBeCloseTo(miniGolf.guess!.start(0).x + 0.2, 9);
    fireEvent.click(screen.getByRole("button", { name: "Go!" }));
    fireEvent.click(screen.getByRole("button", { name: "Science view" }));
    const panel = screen.getByRole("complementary", { name: "Science view" });
    expect(panel.textContent).toMatch(/Ball speed/);
    expect(panel.querySelector("input")).toBeNull();
  });

  it("keeps a heading, and marks the shell to fill a sideways phone, once past the title", () => {
    const { module } = fakeModule();
    const { container } = open(module);
    const shell = container.querySelector(".arcade-shell")!;
    expect(shell.classList.contains("arcade-shell--active")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(shell.classList.contains("arcade-shell--active")).toBe(true);
    expect(screen.getByRole("heading", { level: 1, name: "Mini Golf" })).toBeTruthy();
  });

  it("suggests turning the phone only for games on a wide, flat stage", () => {
    const flat = fakeModule().module;
    const { container, unmount } = open({ ...flat, definition: { ...flat.definition, fixedCamera: true } });
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(container.querySelector(".play3d-rotate")?.textContent).toMatch(/sideways/);
    unmount();
    const other = open(fakeModule().module);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(other.container.querySelector(".play3d-rotate")).toBeNull();
  });

  it("shows the tries a game has left", async () => {
    const { module } = fakeModule();
    const definition = { ...miniGolf, hud: (state: GolfState, level: number) => ({ ...miniGolf.hud(state, level), lives: 2, maxLives: 3 }) };
    open({ ...module, definition });
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Go without a guess" }));
    expect(screen.getByRole("img", { name: "2 of 3 tries left" }).textContent).toBe("♥♥♡");
  });

  it("pauses when the page is hidden", async () => {
    const { module } = fakeModule();
    open(module);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Go without a guess" }));
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Paused" })).toBeTruthy());
    visibility.mockRestore();
  });

  it("offers experiments instead when the device cannot run 3D", () => {
    const memory = createMemoryRouter([{ path: "/", element: <Game3DPage graphics={false} module={fakeModule().module} /> }]);
    render(<RouterProvider router={memory} />);
    expect(screen.getByRole("heading", { name: "Mini Golf needs 3D graphics" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open the Experiment Lab" }).getAttribute("href")).toBe("/experiments");
  });

  it("has no accessibility violations and no number fields or sliders while playing", async () => {
    const { module } = fakeModule();
    const { container } = open(module);
    const check = async () => {
      const results = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
      expect(results.violations.map((violation) => violation.id)).toEqual([]);
      expect(container.querySelectorAll("input[type='number'], input[type='range'], input[type='text']")).toHaveLength(0);
    };
    await check();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    await check();
    fireEvent.click(screen.getByRole("button", { name: "Go without a guess" }));
    await check();
  });

  it("opens Mini Golf from its own address and forwards the old Mini Golf Planet address", async () => {
    const memory = createMemoryRouter(router.routes, { initialEntries: ["/games/mini-golf-planet"] });
    render(<RouterProvider router={memory} />);
    // jsdom has no WebGL, so the game shows its fallback.
    await screen.findByRole("heading", { name: "Mini Golf needs 3D graphics" }, { timeout: 5000 });
    expect(memory.state.location.pathname).toBe("/games/mini-golf");
  });

  it("loads old saved results as Mini Golf progress", async () => {
    await progressRepository.saveGameResult({ gameId: "mini-golf-planet@1", score: 200, difficulty: "Beginner", completionStatus: "completed", completedAt: "2026-11-01T00:00:00.000Z", stars: 2, maxStars: 3 });
    await useProgressStore.getState().reload();
    expect(useProgressStore.getState().levelResults.map((result) => result.gameId)).toEqual(["mini-golf@1"]);
  });
});

describe("levels in the 3D shell", () => {
  /** Mini Golf cut to two holes that end the moment they start. */
  const instant = (outcome: "won" | "lost"): GameModule3D<GolfState> => ({
    ...fakeModule().module,
    definition: {
      ...miniGolf,
      id: `instant-${outcome}`,
      levels: miniGolf.levels.slice(0, 2),
      guess: undefined,
      hint: undefined,
      verdict: () => ({ status: outcome, message: outcome === "won" ? "In the hole." : "Missed." }),
      stars: () => 2,
    },
  });
  const levelResults = () => useProgressStore.getState().levelResults;

  it("opens only the first level at the start", () => {
    open(instant("won"));
    fireEvent.click(screen.getByRole("button", { name: "Level map" }));
    expect(screen.getByRole("button", { name: /^Level 1:/ })).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: /Level 2: locked/ })).toHaveProperty("disabled", true);
  });

  it("records each won level, and the whole game once every level is won", async () => {
    open(instant("won"));
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: /^Go/ }));
    expect(await screen.findByRole("heading", { name: "Level complete!" })).toBeTruthy();
    await waitFor(() => expect(levelResults().map((result) => result.gameId)).toEqual(["instant-won@1"]));
    expect(useProgressStore.getState().results).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Next level" }));
    fireEvent.click(screen.getByRole("button", { name: /^Go/ }));
    await waitFor(() => expect(useProgressStore.getState().results.map((result) => result.gameId)).toEqual(["instant-won"]));
    expect(useProgressStore.getState().results[0]).toMatchObject({ stars: 4, maxStars: 6 });
  });

  it("offers to skip a level after three lost tries, saving the skip so the next level opens", async () => {
    open(instant("lost"));
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      fireEvent.click(screen.getByRole("button", { name: /^Go/ }));
      expect(await screen.findByRole("heading", { name: "Not this time" })).toBeTruthy();
      // From the second loss on there is a hint; a game without its own gives the idea behind it.
      expect(screen.queryByText("Hint:")?.parentElement?.textContent).toBe(attempt >= 2 ? `Hint: ${miniGolf.science.idea}` : undefined);
      if (attempt < 3) {
        expect(screen.queryByRole("button", { name: "Skip this level" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      }
    }
    fireEvent.click(screen.getByRole("button", { name: "Skip this level" }));
    await waitFor(() => expect(levelResults()[0]).toMatchObject({ gameId: "instant-lost@1", completionStatus: "abandoned", stars: 0 }));
  });

  it("pauses with a menu holding How it works and the sound settings", async () => {
    open(fakeModule().module);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Go without a guess" }));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    const menu = await screen.findByRole("dialog", { name: "Paused" });
    fireEvent.click(within(menu).getByRole("button", { name: "How it works" }));
    expect(within(menu).getByRole("region", { name: "How it works" })).toBeTruthy();
    expect(within(menu).getByLabelText("Mute all sound")).toBeTruthy();
    fireEvent.click(within(menu).getByRole("button", { name: "Resume" }));
    expect(screen.queryByRole("dialog", { name: "Paused" })).toBeNull();
  });
});

describe("3D duel matches in the shell", () => {
  beforeEach(() => localStorage.clear());

  const fake = () => {
    const frames: FrameView<SnookerState>[] = [];
    const view: GameView<SnookerState> = { render: (frame) => void frames.push(frame), groundPoint: () => ({ x: 0, y: 0 }), screenPoint: () => ({ x: 0, y: 0 }), resize: () => undefined, setQuality: () => undefined, dispose: () => undefined };
    return { module: { definition: snooker, createView: () => view } satisfies GameModule3D<SnookerState>, frames };
  };
  const show = (module: GameModule3D<SnookerState>) => render(<RouterProvider router={createMemoryRouter([{ path: "/", element: <Game3DPage graphics module={module} /> }])} />);

  it("sets up a two-player frame, saves it at the turn and resumes it next time", async () => {
    const first = fake();
    const opened = show(first.module);
    fireEvent.click(screen.getByRole("button", { name: "Play a match" }));
    fireEvent.click(screen.getByRole("radio", { name: "Two players on this device" }));
    fireEvent.click(screen.getByRole("radio", { name: "Full frame: 15 reds" }));
    fireEvent.click(screen.getByRole("button", { name: "Start match" }));
    await wait(150);
    expect(first.frames.at(-1)!.current.balls).toHaveLength(22);
    expect(screen.getByText(/Player 1's turn/)).toBeTruthy();
    key(" ");
    await wait(150);
    // The tip pad stays folded until asked for.
    expect(screen.queryByRole("button", { name: "Cue tip: up" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cue tip: centre ball" }));
    fireEvent.click(screen.getByRole("button", { name: "Cue tip: up" }));
    await waitFor(() => expect(screen.getByRole("group", { name: "Cue tip: follow" })).toBeTruthy());
    expect((await progressRepository.loadSession("snooker"))?.data).toMatchObject({ version: 1, match: { opponent: "player", arena: 1 } });
    // Matches add no level progress.
    expect(useProgressStore.getState().levelResults).toEqual([]);
    opened.unmount();
    const second = fake();
    show(second.module);
    fireEvent.click(await screen.findByRole("button", { name: "Resume match" }));
    await wait(100);
    expect(second.frames.at(-1)!.current.match).toMatchObject({ opponent: "player", arena: 1 });
  });
});
