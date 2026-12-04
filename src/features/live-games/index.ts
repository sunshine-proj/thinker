import type { LiveGameDefinition } from "../../game-engine/live/liveTypes";
import { basketballLive } from "./basketballLive";
import { reactorLive } from "./reactorLive";
import { shipLive } from "./shipLive";

/** One real-time flagship game per physics world (ROADMAP task 116). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const LIVE_GAMES: readonly LiveGameDefinition<any>[] = Object.freeze([
  shipLive,
  reactorLive,
  basketballLive,
]);

export function findLiveGameFor(relatedGameId: string) {
  return LIVE_GAMES.find((game) => game.relatedGameId === relatedGameId);
}

export function findLiveGame(id: string) {
  return LIVE_GAMES.find((game) => game.id === id);
}
