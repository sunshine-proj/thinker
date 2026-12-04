import type { GameModule3D } from "../../../game-engine/play3d/types";
import { laserHeist3D } from "./game";
import type { HeistState } from "./rules";
import { createHeistView } from "./scene";

export const laserHeistModule: GameModule3D<HeistState> = { definition: laserHeist3D, createView: createHeistView };
