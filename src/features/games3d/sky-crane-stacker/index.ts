import type { GameModule3D } from "../../../game-engine/play3d/types";
import { skyCraneStacker3D } from "./game";
import type { CraneState } from "./rules";
import { createCraneView } from "./scene";

export const skyCraneStackerModule: GameModule3D<CraneState> = { definition: skyCraneStacker3D, createView: createCraneView };
