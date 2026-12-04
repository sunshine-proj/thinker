import type { GameModule3D } from "../../game-engine/play3d/types";

/** One loader per 3D game, so opening a game downloads only its own code and the shared engine. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAME_3D_LOADERS: Readonly<Record<string, () => Promise<GameModule3D<any>>>> = Object.freeze({
  "mini-golf": () => import("./mini-golf").then((module) => module.miniGolfModule),
  snooker: () => import("./snooker").then((module) => module.snookerModule),
  "tank-duel": () => import("./tank-duel").then((module) => module.tankDuelModule),
  "rocket-builder": () => import("./rocket-builder").then((module) => module.rocketBuilderModule),
  "magnetic-pull": () => import("./magnetic-pull").then((module) => module.magneticPullModule),
  "space-duel": () => import("./space-duel").then((module) => module.spaceDuelModule),
});
