import type { ArcadeGameDefinition } from "../../game-engine/arcade/arcadeTypes";
import { LIVE_ARCADE_LOADERS } from "./liveArcade";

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
  "stage-light-show": () => import("./stageLightShow").then((module) => module.stageLightShow),
  "star-spotter": () => import("./starSpotter").then((module) => module.starSpotter),
  "kaleidoscope-studio": () => import("./kaleidoscopeStudio").then((module) => module.kaleidoscopeStudio),
  "opera-glass-smash": () => import("./operaGlassSmash").then((module) => module.operaGlassSmash),
  "monster-hush": () => import("./monsterHush").then((module) => module.monsterHush),
  "whale-post": () => import("./whalePost").then((module) => module.whalePost),
  "pendulum-wave-show": () => import("./pendulumWaveShow").then((module) => module.pendulumWaveShow),
  "satellite-juggler": () => import("./satelliteJuggler").then((module) => module.satelliteJuggler),
  "eclipse-chaser": () => import("./eclipseChaser").then((module) => module.eclipseChaser),
  "star-garden": () => import("./starGarden").then((module) => module.starGarden),
  "black-hole-courier": () => import("./blackHoleCourier").then((module) => module.blackHoleCourier),
  "ghost-hide-and-seek": () => import("./ghostHideAndSeek").then((module) => module.ghostHideAndSeek),
  "double-slit-paintball": () => import("./doubleSlitPaintball").then((module) => module.doubleSlitPaintball),
  "particle-zoo": () => import("./particleZoo").then((module) => module.particleZoo),
  "water-rocket-club": () => import("./waterRocketClub").then((module) => module.waterRocketClub),
  "splash-fountain-park": () => import("./splashFountainPark").then((module) => module.splashFountainPark),
  "kite-festival": () => import("./kiteFestival").then((module) => module.kiteFestival),
  "potion-racers": () => import("./potionRacers").then((module) => module.potionRacers),
  "chain-reaction-pinball": () => import("./chainReactionPinball").then((module) => module.chainReactionPinball),
  "radiation-goalie": () => import("./radiationGoalie").then((module) => module.radiationGoalie),
  "mass-magic-market": () => import("./massMagicMarket").then((module) => module.massMagicMarket),
  "mini-golf-planet": () => import("./miniGolfPlanet").then((module) => module.miniGolfPlanet),
  "egg-crash-buddies": () => import("./eggCrashBuddies").then((module) => module.eggCrashBuddies),
  "sensor-spy-robot": () => import("./sensorSpyRobot").then((module) => module.sensorSpyRobot),
  "treehouse-bridges": () => import("./treehouseBridges").then((module) => module.treehouseBridges),
  ...LIVE_ARCADE_LOADERS,
});
