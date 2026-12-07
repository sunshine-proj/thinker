import type { LiveGameDefinition } from "../../game-engine/live/liveTypes";

/**
 * One loader per playground game, so a game page downloads only its own definition and
 * physics instead of all thirty. Tests check that this list matches `PLAYGROUND_GAMES`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PLAYGROUND_GAME_LOADERS: Readonly<Record<string, () => Promise<LiveGameDefinition<any>>>> = Object.freeze({
  "skate-park": () => import("./skatePark").then((module) => module.skatePark),
  "water-balloon-fight": () => import("./waterBalloonFight").then((module) => module.waterBalloonFight),
});
