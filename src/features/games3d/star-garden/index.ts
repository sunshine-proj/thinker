import type { GameModule3D } from "../../../game-engine/play3d/types";
import { starGarden3D } from "./game";
import type { GardenState } from "./rules";
import { createGardenView } from "./scene";

export const starGardenModule: GameModule3D<GardenState> = { definition: starGarden3D, createView: createGardenView };
