import type { GameModule3D } from "../../../game-engine/play3d/types";
import { kiteFestival3D } from "./game";
import type { KiteGameState } from "./rules";
import { createKiteView } from "./scene";

export const kiteFestivalModule: GameModule3D<KiteGameState> = { definition: kiteFestival3D, createView: createKiteView };
