import type { GameModule3D } from "../../../game-engine/play3d/types";
import { isotopePuzzle3D } from "./game";
import type { IsotopeState } from "./rules";
import { createIsotopeView } from "./scene";

export const isotopePuzzleModule: GameModule3D<IsotopeState> = { definition: isotopePuzzle3D, createView: createIsotopeView };
