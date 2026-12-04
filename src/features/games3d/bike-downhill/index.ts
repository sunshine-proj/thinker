import type { GameModule3D } from "../../../game-engine/play3d/types";
import { bikeDownhill3D } from "./game";
import type { BikeState } from "./rules";
import { createBikeView } from "./scene";

export const bikeDownhillModule: GameModule3D<BikeState> = { definition: bikeDownhill3D, createView: createBikeView };
