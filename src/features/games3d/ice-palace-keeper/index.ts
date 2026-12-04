import type { GameModule3D } from "../../../game-engine/play3d/types";
import { icePalaceKeeper3D } from "./game";
import type { PalaceState } from "./rules";
import { createPalaceView } from "./scene";

export const icePalaceKeeperModule: GameModule3D<PalaceState> = { definition: icePalaceKeeper3D, createView: createPalaceView };
