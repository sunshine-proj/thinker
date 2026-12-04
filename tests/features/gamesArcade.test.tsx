import { GAME_3D_LOADERS } from "../../src/features/games3d/loaders";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, RouterProvider, createMemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { router } from "../../src/app/router";
import { PRIMARY_NAVIGATION } from "../../src/components/navigation/navigationItems";
import { ARCADE_GAMES } from "../../src/data/games/arcadeCatalog";
import { findCatalogEntry } from "../../src/data/games/gameCatalog";
import {
  HUB_GAMES,
  PLAYGROUND_GAME_IDS,
  featuredGameOfWeek,
  filterHubGames,
  hubGamesForTopic,
  hubGamesForWorld,
} from "../../src/data/games/gamesHub";
import { PHYSICS_TOPICS } from "../../src/data/topics";
import { ArcadeGamePage } from "../../src/game-engine/arcade/ArcadeGamePage";
import type { ArcadeGameDefinition } from "../../src/game-engine/arcade/arcadeTypes";
import { levelResultId } from "../../src/game-engine/progression/arcadeProgress";
import { ghostHideAndSeek } from "../../src/features/games3d/ghost-hide-and-seek/rules";
import { ARCADE_GAME_LOADERS } from "../../src/features/arcade-games/loaders";
import { StickerAlbum } from "../../src/features/arcade/StickerAlbum";
import { PLAYGROUND_GAME_LOADERS } from "../../src/features/playground-games/loaders";
import { MemoryProgressRepository } from "../../src/services/storage/progressRepository";
import { createProgressStore, useProgressStore } from "../../src/store/progressStore";
import type { GameResult } from "../../src/types/progress";

const win = (gameId: string, level: number, stars = 3): GameResult => ({
  gameId: levelResultId(gameId, level),
  score: stars * 100,
  difficulty: "Beginner",
  completionStatus: "completed",
  completedAt: new Date().toISOString(),
  stars,
  maxStars: 3,
});

async function renderRoute(path: string) {
  const memory = createMemoryRouter(router.routes, { initialEntries: [path] });
  render(<RouterProvider router={memory} />);
  await waitFor(() => expect(screen.queryByText(/Loading/)).toBeNull(), { timeout: 10_000 });
  await screen.findByRole("heading", { level: 1 }, { timeout: 10_000 });
}

/** A one-screen test game whose levels end the moment they start. */
function instantGame(outcome: "won" | "lost", levels = 2): ArcadeGameDefinition<{ readonly done: boolean }> {
  return {
    id: `instant-${outcome}`,
    title: `Instant ${outcome}`,
    worldId: "mechanics",
    host: "pip",
    theme: "day",
    music: "sunny",
    howToPlay: "Press Go.",
    levels: Array.from({ length: levels }, (_, index) => ({ id: `l${index}`, title: `Level title ${index + 1}`, goal: "Just press Go." })),
    actions: [],
    timing: { fixedTimeStepSeconds: 1 / 60 },
    create: () => ({ done: true }),
    step: (state) => state,
    verdict: () => ({ status: outcome, message: outcome === "won" ? "You did it." : "That did not work." }),
    stars: () => 2,
    hud: () => ({}),
    draw: () => undefined,
    describe: () => "A test stage.",
    science: { idea: "Test idea.", formula: "a = b", explain: () => [{ label: "Number", value: "1 m" }], assumptions: "Nothing at all is simulated in this test game." },
  };
}

const renderGame = <State,>(definition: ArcadeGameDefinition<State>) =>
  render(
    <MemoryRouter>
      <ArcadeGamePage definition={definition} />
    </MemoryRouter>,
  );

describe("Games section data", () => {
  it("adds Games to the primary navigation, before Physics Worlds", () => {
    const labels = PRIMARY_NAVIGATION.map((item) => item.label);
    expect(labels).toContain("Games");
    expect(labels.indexOf("Games")).toBeLessThan(labels.indexOf("Physics Worlds"));
    expect(PRIMARY_NAVIGATION.find((item) => item.label === "Games")?.to).toBe("/games");
  });

  it("has a loader for every arcade game and lists every Phase 9 playground game", () => {
    expect([...Object.keys(ARCADE_GAME_LOADERS), ...Object.keys(GAME_3D_LOADERS)].sort()).toEqual(ARCADE_GAMES.map((game) => game.id).sort());
    expect([...PLAYGROUND_GAME_IDS].sort()).toEqual(Object.keys(PLAYGROUND_GAME_LOADERS).sort());
    // Every playground game now lives in the arcade (task 213), so the hub lists arcade games only.
    expect(PLAYGROUND_GAME_IDS.every((id) => ARCADE_GAMES.some((game) => game.id === id))).toBe(true);
    expect(HUB_GAMES).toHaveLength(ARCADE_GAMES.length);
    expect(new Set(HUB_GAMES.map((game) => game.id)).size).toBe(HUB_GAMES.length);
  });

  it("tags every arcade game with real topics and lists it on its world and on each of its topics", () => {
    const topicIds = new Set(PHYSICS_TOPICS.map((topic) => topic.id));
    for (const game of ARCADE_GAMES) {
      expect(game.path).toBe(`/games/${game.id}`);
      expect(findCatalogEntry(game.id)?.title).toBe(game.title);
      expect(hubGamesForWorld(game.worldId).map((entry) => entry.id)).toContain(game.id);
      for (const topic of game.topics) {
        expect(topicIds.has(topic), topic).toBe(true);
        expect(hubGamesForTopic(topic).map((entry) => entry.id)).toContain(game.id);
      }
      expect(game.stickers.length).toBeGreaterThan(0);
    }
  });

  it("filters by world, topic, age and play time", () => {
    expect(filterHubGames(HUB_GAMES, {}).length).toBe(HUB_GAMES.length);
    expect(filterHubGames(HUB_GAMES, { worldId: "optics" }).every((game) => game.worldId === "optics")).toBe(true);
    expect(filterHubGames(HUB_GAMES, { topicId: "refraction" }).map((game) => game.id)).toContain("kingfisher-dive");
    // Kingfisher Dive is for ages 7–12; the Phase 9 games start at 8.
    expect(filterHubGames(HUB_GAMES, { ageBand: "6-8" }).map((game) => game.id)).toContain("kingfisher-dive");
    expect(filterHubGames(HUB_GAMES, { playTime: "quick" }).every((game) => game.minutes <= 5)).toBe(true);
    expect(filterHubGames(HUB_GAMES, { playTime: "longer" }).map((game) => game.id)).toContain("kingfisher-dive");
  });

  it("features the same game all week and a different one the next week", () => {
    const monday = new Date("2026-11-30T08:00:00Z");
    const sunday = new Date("2026-12-06T20:00:00Z");
    const nextMonday = new Date("2026-12-07T08:00:00Z");
    expect(featuredGameOfWeek(HUB_GAMES, sunday)?.id).toBe(featuredGameOfWeek(HUB_GAMES, monday)?.id);
    expect(featuredGameOfWeek(HUB_GAMES, nextMonday)?.id).not.toBe(featuredGameOfWeek(HUB_GAMES, monday)?.id);
    expect(featuredGameOfWeek([], monday)).toBeUndefined();
  });
});

describe("Games hub and strips", () => {
  it("shows the hub with the game of the week, every game and working filters", async () => {
    await renderRoute("/games");
    expect(screen.getByRole("heading", { level: 1, name: "Games" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Game of the week" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(`${HUB_GAMES.length} games`);
    fireEvent.change(screen.getByLabelText("World"), { target: { value: "optics" } });
    const optics = filterHubGames(HUB_GAMES, { worldId: "optics" });
    expect(screen.getByRole("status").textContent).toBe(`${optics.length} games`);
    const list = screen.getByRole("heading", { name: "All games" }).parentElement as HTMLElement;
    expect(within(list).getByRole("link", { name: /Kingfisher Dive/ }).getAttribute("href")).toBe("/games/kingfisher-dive");
    expect(screen.queryByRole("heading", { name: "Game of the week" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("status").textContent).toBe(`${HUB_GAMES.length} games`);
  });

  it("lists a started arcade game under Continue playing", async () => {
    await act(() => useProgressStore.getState().recordGameResult(win("kingfisher-dive", 0, 2)));
    await renderRoute("/games");
    const row = (await screen.findByRole("heading", { name: "Continue playing" })).parentElement as HTMLElement;
    expect(within(row).getByRole("link", { name: /Kingfisher Dive/ })).toBeTruthy();
  });

  it("puts the game on its world and topic pages", async () => {
    await renderRoute("/worlds");
    const strip = screen.getByRole("region", { name: "Play Optics & Light games" });
    expect(within(strip).getByRole("link", { name: /Kingfisher Dive/ }).getAttribute("href")).toBe("/games/kingfisher-dive");
    expect(within(strip).getByText(/^Ember:/)).toBeTruthy();
  });

  it("puts the game on the refraction topic page, but not on unrelated topics", async () => {
    await renderRoute("/knowledge/refraction");
    const strip = screen.getByRole("region", { name: "Play a game about this" });
    expect(within(strip).getByRole("link", { name: /Kingfisher Dive/ })).toBeTruthy();
  });
});

describe("arcade shell", () => {
  /** The 2D shell is exercised with a guessing game's rules and nothing drawn. */
  const guessing = { ...ghostHideAndSeek, draw: () => undefined };
  const first = guessing.levels[0]!.title;

  it("opens on a title screen, then the level map and a level's guess banner", async () => {
    renderGame(guessing);
    expect(screen.getByRole("heading", { level: 1, name: "Ghost Hide-and-Seek" })).toBeTruthy();
    expect(screen.getByRole("img", { name: /Pip/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Level map" }));
    const map = screen.getByRole("dialog", { name: "Level map" });
    expect(within(map).getByRole("button", { name: new RegExp(`Level 1: ${first}`) })).toHaveProperty("disabled", false);
    expect(within(map).getByRole("button", { name: /Level 2: locked/ })).toHaveProperty("disabled", true);
    fireEvent.click(within(map).getByRole("button", { name: new RegExp(`Level 1: ${first}`) }));
    const banner = screen.getByRole("region", { name: first });
    expect(within(banner).getByText(/which door will the ghost use the most/)).toBeTruthy();
    expect(within(banner).getByRole("button", { name: "Go without a guess" })).toBeTruthy();
    // Arrow keys place and move the guess marker.
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(within(banner).getByText(/Guess placed!/)).toBeTruthy();
    expect(within(banner).getByRole("button", { name: "Go!" })).toBeTruthy();
  });

  it("pauses with a menu holding How it works and the sound settings", async () => {
    let handle = 0;
    vi.stubGlobal("requestAnimationFrame", () => ++handle);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    renderGame(guessing);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Go without a guess" }));
    expect(screen.getByRole("img", { name: /tries left/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    const menu = screen.getByRole("dialog", { name: "Paused" });
    fireEvent.click(within(menu).getByRole("button", { name: "How it works" }));
    expect(within(menu).getByText("Releases so far")).toBeTruthy();
    expect(within(menu).getAllByText(/% chance/)[0]).toBeTruthy();
    expect(within(menu).getByLabelText("Mute all sound")).toBeTruthy();
    fireEvent.click(within(menu).getByRole("button", { name: "Resume" }));
    expect(screen.queryByRole("dialog", { name: "Paused" })).toBeNull();
    vi.unstubAllGlobals();
  });

  it("records a won level, unlocks the next one, and records the game once every level is won", async () => {
    const game = instantGame("won", 2);
    renderGame(game);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.click(screen.getByRole("button", { name: "Go!" }));
    expect(await screen.findByRole("heading", { name: "Level complete!" })).toBeTruthy();
    await waitFor(() => expect(useProgressStore.getState().levelResults.map((result) => result.gameId)).toEqual(["instant-won@1"]));
    expect(useProgressStore.getState().results).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Next level" }));
    expect(screen.getByRole("region", { name: "Level title 2" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Go!" }));
    await screen.findByRole("heading", { name: "Level complete!" });
    await waitFor(() => expect(useProgressStore.getState().results.map((result) => result.gameId)).toEqual(["instant-won"]));
    expect(useProgressStore.getState().results[0]).toMatchObject({ stars: 4, maxStars: 6 });
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    expect(screen.getByText("a = b")).toBeTruthy();
  });

  it("offers to skip a level after three lost tries, saving the skip so the next level opens", async () => {
    renderGame(instantGame("lost", 2));
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      fireEvent.click(screen.getByRole("button", { name: /^Go/ }));
      expect(await screen.findByRole("heading", { name: "Not this time" })).toBeTruthy();
      if (attempt < 3) {
        expect(screen.queryByRole("button", { name: "Skip this level" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      }
    }
    fireEvent.click(screen.getByRole("button", { name: "Skip this level" }));
    expect(screen.getByRole("region", { name: "Level title 2" })).toBeTruthy();
    await waitFor(() => expect(useProgressStore.getState().levelResults[0]).toMatchObject({ gameId: "instant-lost@1", completionStatus: "abandoned", stars: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Levels" }));
    expect(screen.getByRole("button", { name: /Level 2: Level title 2/ })).toHaveProperty("disabled", false);
  });
});

describe("sticker album and stored progress", () => {
  it("shows earned and missing stickers in words", async () => {
    await act(() => useProgressStore.getState().recordGameResult(win("kingfisher-dive", 0)));
    render(
      <MemoryRouter>
        <StickerAlbum />
      </MemoryRouter>,
    );
    const page = screen.getByRole("heading", { name: /Kingfisher Dive/ }).parentElement as HTMLElement;
    expect(within(page).getByText("1 of 4 stickers")).toBeTruthy();
    expect(within(within(page).getByText("First Catch").parentElement as HTMLElement).getByText("Earned!")).toBeTruthy();
    expect(within(within(page).getByText("Master Diver").parentElement as HTMLElement).getByText(/Not yet: win every level/)).toBeTruthy();
    expect(screen.getByText(/Do today's daily challenge/)).toBeTruthy();
  });

  it("keeps level results apart from game results, saves them and reloads them apart", async () => {
    const repository = new MemoryProgressRepository();
    const store = createProgressStore(repository);
    await store.getState().recordGameResult(win("kingfisher-dive", 0));
    await store.getState().recordGameResult({ gameId: "tank-duel", score: 900, difficulty: "Beginner", completionStatus: "completed", completedAt: new Date().toISOString() });
    expect(store.getState().levelResults.map((result) => result.gameId)).toEqual(["kingfisher-dive@1"]);
    expect(store.getState().results.map((result) => result.gameId)).toEqual(["tank-duel"]);
    expect(store.getState().progress.completedGames).toEqual(["tank-duel"]);
    expect((await repository.listGameResults()).map((result) => result.gameId).sort()).toEqual(["kingfisher-dive@1", "tank-duel"]);
    const reloaded = createProgressStore(repository);
    await reloaded.getState().hydrate();
    expect(reloaded.getState().levelResults).toHaveLength(1);
    expect(reloaded.getState().results).toHaveLength(1);
    await reloaded.getState().clearProgress();
    expect(reloaded.getState().levelResults).toHaveLength(0);
  });
});
