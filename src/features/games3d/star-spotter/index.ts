import type { GameModule3D } from "../../../game-engine/play3d/types";
import { starSpotter3D } from "./game";
import type { SpotterState } from "./rules";
import { createSpotterView } from "./scene";

export const starSpotterModule: GameModule3D<SpotterState> = { definition: starSpotter3D, createView: createSpotterView };
