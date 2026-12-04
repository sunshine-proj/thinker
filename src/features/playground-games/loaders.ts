import type { LiveGameDefinition } from "../../game-engine/live/liveTypes";

/**
 * One loader per playground game, so a game page downloads only its own definition and
 * physics instead of all thirty. Tests check that this list matches `PLAYGROUND_GAMES`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PLAYGROUND_GAME_LOADERS: Readonly<Record<string, () => Promise<LiveGameDefinition<any>>>> = Object.freeze({
  "fossil-detective": () => import("./fossilDetective").then((module) => module.fossilDetective),
  "isotope-puzzle": () => import("./isotopePuzzle").then((module) => module.isotopePuzzle),
  "paper-plane-contest": () => import("./paperPlaneContest").then((module) => module.paperPlaneContest),
  "pirate-cargo-ship": () => import("./pirateCargoShip").then((module) => module.pirateCargoShip),
  "skate-park": () => import("./skatePark").then((module) => module.skatePark),
  "star-furnace": () => import("./starFurnace").then((module) => module.starFurnace),
  "submarine-explorer": () => import("./submarineExplorer").then((module) => module.submarineExplorer),
  "water-balloon-fight": () => import("./waterBalloonFight").then((module) => module.waterBalloonFight),
});
