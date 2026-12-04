import type { GameModule3D } from "../../../game-engine/play3d/types";
import { stageLightShow3D } from "./game";
import type { LightShowState } from "./rules";
import { createLightShowView } from "./scene";

export const stageLightShowModule: GameModule3D<LightShowState> = { definition: stageLightShow3D, createView: createLightShowView };
