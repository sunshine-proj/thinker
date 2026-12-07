import type { ArcadeGameDefinition } from "../../game-engine/arcade/arcadeTypes";
import { LIVE_ARCADE_LOADERS } from "./liveArcade";

/**
 * One loader per Games arcade game, so opening a game downloads only its own code. A test
 * checks that this list matches `ARCADE_GAMES` in the catalog.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ARCADE_GAME_LOADERS: Readonly<Record<string, () => Promise<ArcadeGameDefinition<any>>>> = Object.freeze({
  "radiation-goalie": () => import("./radiationGoalie").then((module) => module.radiationGoalie),
  "egg-crash-buddies": () => import("./eggCrashBuddies").then((module) => module.eggCrashBuddies),
  "sensor-spy-robot": () => import("./sensorSpyRobot").then((module) => module.sensorSpyRobot),
  ...LIVE_ARCADE_LOADERS,
});
