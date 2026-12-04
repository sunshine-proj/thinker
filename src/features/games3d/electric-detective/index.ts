import type { GameModule3D } from "../../../game-engine/play3d/types";
import { electricDetective3D } from "./game";
import type { DetectiveState } from "./rules";
import { createDetectiveView } from "./scene";

export const electricDetectiveModule: GameModule3D<DetectiveState> = { definition: electricDetective3D, createView: createDetectiveView };
