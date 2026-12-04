import type { GameModule3D } from "../../../game-engine/play3d/types";
import { pulleyPals3D } from "./game";
import type { PulleyState } from "./rules";
import { createPulleyView } from "./scene";

export const pulleyPalsModule: GameModule3D<PulleyState> = { definition: pulleyPals3D, createView: createPulleyView };
