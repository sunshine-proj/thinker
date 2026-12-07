import type { GameModule3D } from "../../../game-engine/play3d/types";
import { splashFountainPark3D } from "./game";
import type { ParkState } from "./rules";
import { createParkView } from "./scene";

export const splashFountainParkModule: GameModule3D<ParkState> = { definition: splashFountainPark3D, createView: createParkView };
