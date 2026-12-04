import type { GameModule3D } from "../../../game-engine/play3d/types";
import { materialDetective3D } from "./game";
import type { DetectiveState } from "./rules";
import { createDetectiveView } from "./scene";

export const materialDetectiveModule: GameModule3D<DetectiveState> = { definition: materialDetective3D, createView: createDetectiveView };
