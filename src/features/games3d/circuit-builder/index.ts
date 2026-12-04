import type { GameModule3D } from "../../../game-engine/play3d/types";
import { circuitBuilder3D } from "./game";
import type { BuilderState } from "./rules";
import { createBuilderView } from "./scene";

export const circuitBuilderModule: GameModule3D<BuilderState> = { definition: circuitBuilder3D, createView: createBuilderView };
