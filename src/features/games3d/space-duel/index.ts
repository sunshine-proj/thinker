import type { GameModule3D } from "../../../game-engine/play3d/types";
import { spaceDuel, type DuelState } from "./game";
import { createDuelView } from "./scene";

export const spaceDuelModule: GameModule3D<DuelState> = { definition: spaceDuel, createView: createDuelView };
