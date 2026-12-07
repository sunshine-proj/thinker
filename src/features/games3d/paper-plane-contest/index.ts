import type { GameModule3D } from "../../../game-engine/play3d/types";
import { paperPlaneContest3D } from "./game";
import type { PlaneState } from "./rules";
import { createPaperPlaneView } from "./scene";

export const paperPlaneContestModule: GameModule3D<PlaneState> = { definition: paperPlaneContest3D, createView: createPaperPlaneView };
