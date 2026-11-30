import type { ArcadeGameDefinition } from "../../game-engine/arcade/arcadeTypes";

/**
 * One loader per Games arcade game, so opening a game downloads only its own code. A test
 * checks that this list matches `ARCADE_GAMES` in the catalog.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ARCADE_GAME_LOADERS: Readonly<Record<string, () => Promise<ArcadeGameDefinition<any>>>> = Object.freeze({
  "kingfisher-dive": () => import("./kingfisherDive").then((module) => module.kingfisherDive),
  "pumpkin-launcher": () => import("./pumpkinLauncher").then((module) => module.pumpkinLauncher),
  "spinning-top-arena": () => import("./spinningTopArena").then((module) => module.spinningTopArena),
  "sky-crane-stacker": () => import("./skyCraneStacker").then((module) => module.skyCraneStacker),
  "sling-toss": () => import("./slingToss").then((module) => module.slingToss),
  "pulley-pals": () => import("./pulleyPals").then((module) => module.pulleyPals),
  "maglev-dash": () => import("./maglevDash").then((module) => module.maglevDash),
  "dynamo-disco": () => import("./dynamoDisco").then((module) => module.dynamoDisco),
  "spark-soccer": () => import("./sparkSoccer").then((module) => module.sparkSoccer),
  "aurora-guardians": () => import("./auroraGuardians").then((module) => module.auroraGuardians),
  "popcorn-party": () => import("./popcornParty").then((module) => module.popcornParty),
  "ice-palace-keeper": () => import("./icePalaceKeeper").then((module) => module.icePalaceKeeper),
  "molecule-mosh-pit": () => import("./moleculeMoshPit").then((module) => module.moleculeMoshPit),
});
