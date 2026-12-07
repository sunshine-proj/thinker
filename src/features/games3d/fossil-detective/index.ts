import type { GameModule3D } from "../../../game-engine/play3d/types";
import { fossilDetective3D } from "./game";
import type { FossilState } from "./rules";
import { createFossilView } from "./scene";

export const fossilDetectiveModule: GameModule3D<FossilState> = { definition: fossilDetective3D, createView: createFossilView };
