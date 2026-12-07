import type { GameModule3D } from "../../../game-engine/play3d/types";
import { eggCrash3D } from "./game";
import type { EggState } from "./rules";
import { createEggView } from "./scene";

export const eggCrashBuddiesModule: GameModule3D<EggState> = { definition: eggCrash3D, createView: createEggView };
