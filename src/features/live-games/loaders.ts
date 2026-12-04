import type { LiveGameDefinition } from "../../game-engine/live/liveTypes";

/**
 * The flagship live games, loaded one at a time (ROADMAP task 216): each game, with only the physics it
 * uses, is its own chunk, for its lab page (/worlds/<world>/<game>/live) and its arcade version alike.
 * Keyed by the classic game each belongs to; `tests/games/liveGames.test.tsx` checks this list against
 * `LIVE_GAMES`.
 */
// oxlint-disable-next-line typescript/no-explicit-any
type AnyLive = LiveGameDefinition<any>;

export const LIVE_GAME_LOADERS: Readonly<Record<string, { readonly worldId: string; readonly load: () => Promise<AnyLive> }>> = Object.freeze({
  "ship-designer": { worldId: "fluids", load: () => import("./shipLive").then((module) => module.shipLive) },
  "reactor-operator": { worldId: "nuclear", load: () => import("./reactorLive").then((module) => module.reactorLive) },
  "basketball-challenge": { worldId: "everyday", load: () => import("./basketballLive").then((module) => module.basketballLive) },
});
