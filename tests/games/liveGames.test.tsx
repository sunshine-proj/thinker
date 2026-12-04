import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { range } from "./liveSweep";
import { LIVE_VERSIONS } from "../../src/data/games/liveGames";
import { PHYSICS_WORLDS, findCatalogEntry } from "../../src/data/games/gameCatalog";
import { runLiveGame } from "../../src/game-engine/live/liveModel";
import { LiveGameRoute } from "../../src/features/live-games/LiveGameRoute";
import { LIVE_GAME_LOADERS } from "../../src/features/live-games/loaders";
import { LIVE_GAMES } from "../../src/features/live-games";
import { basketballLive } from "../../src/features/live-games/basketballLive";
import { reactorLive, reactivityFor } from "../../src/features/live-games/reactorLive";
import { bargeCondition, shipLive } from "../../src/features/live-games/shipLive";
import { STANDARD_GRAVITY } from "../../src/physics/core";

describe("live games registry", () => {
  it("has one flagship live game per physics world, each linked from its classic game", () => {
    // These lost theirs when those games were rebuilt in 3D (Phases 13 and 14).
    const rebuilt = new Set(["astronomy", "electromagnetism", "mechanics", "modern-physics", "optics", "thermodynamics", "waves"]);
    expect(new Set(LIVE_GAMES.map((game) => game.worldId))).toEqual(new Set(PHYSICS_WORLDS.map((world) => world.id).filter((id) => !rebuilt.has(id))));
    for (const game of LIVE_GAMES) {
      expect(game.relatedGameId).toBeTruthy();
      if (!game.relatedGameId) continue;
      expect(findCatalogEntry(game.relatedGameId)?.path).toBe(`/worlds/${game.worldId}/${game.relatedGameId}`);
      expect(LIVE_VERSIONS[game.relatedGameId]).toEqual({ id: game.id, title: game.title });
      expect(game.levels.length).toBeGreaterThanOrEqual(3);
      expect(game.assumptions.length).toBeGreaterThan(40);
    }
  });
});

const expectWin = (result: { verdict: { status: string; message: string } }) => {
  expect(result.verdict.status, result.verdict.message).toBe("won");
};

describe("every live level can be won by a sensible player", () => {
  it("Ship Designer Live: balanced loading wins; one-sided loading capsizes", () => {
    [30, 80, 120, 20, 50, 60, 100, 90, 110, 130].forEach((tonnes, level) => {
      let loaded = 0;
      const result = runLiveGame(shipLive, level, () => {
        const press = loaded < tonnes ? ["load"] : [];
        loaded += press.length ? 10 : 0;
        return { values: { mass: 10, offset: 0 }, press };
      }, 30);
      expectWin(result);
    });
    expect(bargeCondition([{ massKg: 15_000, offset: 2.5 }, { massKg: 15_000, offset: 2.5 }]).heel).toBeGreaterThan(5);
    let count = 0;
    const tipped = runLiveGame(shipLive, 2, () => ({ values: { mass: 15, offset: 2.5 }, press: count++ < 20 ? ["load"] : [] }), 30);
    expect(tipped.verdict.status).toBe("lost");
  });

  it("Reactor Operator Live: withdraw to a 20 s period, then trim to critical", () => {
    const critical = 100 / 3;
    const insertionFor = (rho: number) => ((0.01 - rho) / 0.03) * 100;
    [0.5, 1, 0.2, 0.3, 0.75, 0.5, 0.6, 0.15, 0.9, 0.45].map((target, level) => ({ level, target })).forEach(({ level, target }) => {
      const result = runLiveGame(reactorLive, level, (_t, s) => {
        const ratio = s.power / target;
        const rods = ratio < 0.85 ? insertionFor(0.0025) : ratio > 1.15 ? insertionFor(-0.003) : critical + 60 * (ratio - 1);
        return { values: { rods } };
      }, 400);
      expectWin(result);
    });
    expect(reactivityFor(critical)).toBeCloseTo(0, 12);
    const tripped = runLiveGame(reactorLive, 0, () => ({ values: { rods: 20 } }), 30);
    expect(tripped.verdict.status).toBe("lost");
    expect(tripped.verdict.message).toMatch(/Period trip/);
    expect(runLiveGame(reactorLive, 0, () => ({ values: { rods: 10 } }), 30).verdict.message).toMatch(/Prompt-critical/);
  });

  it("Basketball Challenge Live: the exact release speed scores from every spot", () => {
    const speedFor = (distance: number, angle: number) => {
      const t = (angle * Math.PI) / 180;
      return Math.sqrt((STANDARD_GRAVITY * distance ** 2) / (2 * Math.cos(t) ** 2 * (distance * Math.tan(t) - 1.05)));
    };
    [4.2, 6.75, 5, 2.5, 5.5, 8, 6, 4, 10, 7].forEach((d, level) => {
      // The lowest release angle whose exact speed clears any defender and scores.
      const angle = range(40, 75, 1).find((a) => runLiveGame(basketballLive, level, (t) => ({ values: { angle: a, speed: speedFor(d, a) }, press: t === 0 ? ["shoot"] : [] }), 5).verdict.status === "won");
      expect(angle, `level ${level}`).toBeDefined();
    });
    const blocked = runLiveGame(basketballLive, 2, (t) => ({ values: { angle: 25, speed: 9 }, press: t === 0 ? ["shoot"] : [] }), 5);
    expect(blocked.state.lastResult).toMatch(/Blocked/);
  });
});

describe("live game page", () => {
  const renderLive = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<LiveGameRoute />} path="/worlds/:worldId/:gameId/live" />
        </Routes>
      </MemoryRouter>,
    );

  it("renders levels, controls and a link back to the classic game", async () => {
    renderLive("/worlds/fluids/ship-designer/live");
    expect(await screen.findByRole("heading", { level: 1, name: "Ship Designer Live" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /classic round-based version/ }).getAttribute("href")).toBe("/worlds/fluids/ship-designer");
    fireEvent.click(screen.getByRole("button", { name: /^2\. / }));
    expect(screen.getByText(/Ready\. Press Start/)).toBeTruthy();
  });

  it("updates live sliders", async () => {
    renderLive("/worlds/fluids/ship-designer/live");
    const [slider] = await screen.findAllByRole("slider");
    fireEvent.change(slider!, { target: { value: slider!.getAttribute("max") } });
    expect((slider as HTMLInputElement).value).toBe(slider!.getAttribute("max"));
  });

  it("shows not-found for a game without a live version or a wrong world", async () => {
    renderLive("/worlds/mechanics/bridge-builder/live");
    expect(screen.queryByRole("heading", { name: /Live/ })).toBeNull();
    renderLive("/worlds/mechanics/ship-designer/live");
    expect(screen.queryByText("Loading the game…")).toBeNull();
  });

  it("loads each live game on its own, from a list that matches the games", async () => {
    expect(Object.keys(LIVE_GAME_LOADERS).sort()).toEqual(LIVE_GAMES.map((game) => game.relatedGameId).sort());
    for (const game of LIVE_GAMES) {
      const entry = LIVE_GAME_LOADERS[game.relatedGameId!]!;
      expect(entry.worldId).toBe(game.worldId);
      expect(await entry.load()).toBe(game);
    }
  });
});
