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
  "pumpkin-launcher": () => import("./pumpkin-launcher").then((module) => module.pumpkinLauncherModule),
  "spinning-top-arena": () => import("./spinning-top-arena").then((module) => module.spinningTopArenaModule),
  "sky-crane-stacker": () => import("./sky-crane-stacker").then((module) => module.skyCraneStackerModule),
  "sling-toss": () => import("./sling-toss").then((module) => module.slingTossModule),
  "pulley-pals": () => import("./pulley-pals").then((module) => module.pulleyPalsModule),
  "dynamo-disco": () => import("./dynamo-disco").then((module) => module.dynamoDiscoModule),
  "mass-magic-market": () => import("./mass-magic-market").then((module) => module.massMagicMarketModule),
  "chain-reaction-pinball": () => import("./chain-reaction-pinball").then((module) => module.chainReactionPinballModule),
  "pendulum-wave-show": () => import("./pendulum-wave-show").then((module) => module.pendulumWaveShowModule),
  "aurora-guardians": () => import("./aurora-guardians").then((module) => module.auroraGuardiansModule),
});
