import type { GameModule3D } from "../../../game-engine/play3d/types";
import { submarineExplorer3D } from "./game";
import type { SubState } from "./rules";
import { createSubmarineView } from "./scene";

export const submarineExplorerModule: GameModule3D<SubState> = { definition: submarineExplorer3D, createView: createSubmarineView };
