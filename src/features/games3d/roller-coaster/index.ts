import type { GameModule3D } from "../../../game-engine/play3d/types";
import { rollerCoaster3D } from "./game";
import type { CoasterState } from "./rules";
import { createCoasterView } from "./scene";

export const rollerCoasterModule: GameModule3D<CoasterState> = { definition: rollerCoaster3D, createView: createCoasterView };
