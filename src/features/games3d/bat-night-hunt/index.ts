import type { GameModule3D } from "../../../game-engine/play3d/types";
import { batNightHunt3D } from "./game";
import type { BatState } from "./rules";
import { createBatView } from "./scene";

export const batNightHuntModule: GameModule3D<BatState> = { definition: batNightHunt3D, createView: createBatView };
