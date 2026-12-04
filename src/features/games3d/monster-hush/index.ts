import type { GameModule3D } from "../../../game-engine/play3d/types";
import { monsterHush3D } from "./game";
import type { HushState } from "./rules";
import { createHushView } from "./scene";

export const monsterHushModule: GameModule3D<HushState> = { definition: monsterHush3D, createView: createHushView };
