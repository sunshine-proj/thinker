import type { GameModule3D } from "../../../game-engine/play3d/types";
import { pipePuzzle3D } from "./game";
import type { PipeState } from "./rules";
import { createPipeView } from "./scene";

export const pipePuzzleModule: GameModule3D<PipeState> = { definition: pipePuzzle3D, createView: createPipeView };
