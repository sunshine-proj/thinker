import type { GameModule3D } from "../../../game-engine/play3d/types";
import { dominoRally3D } from "./game";
import type { RallyState } from "./rules";
import { createRallyView } from "./scene";

export const dominoRallyModule: GameModule3D<RallyState> = { definition: dominoRally3D, createView: createRallyView };
