import type { GameModule3D } from "../../../game-engine/play3d/types";
import { slingToss3D } from "./game";
import type { SlingState } from "./rules";
import { createSlingView } from "./scene";

export const slingTossModule: GameModule3D<SlingState> = { definition: slingToss3D, createView: createSlingView };
