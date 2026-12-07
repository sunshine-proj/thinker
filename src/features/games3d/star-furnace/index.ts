import type { GameModule3D } from "../../../game-engine/play3d/types";
import { starFurnace3D } from "./game";
import type { FurnaceState } from "./rules";
import { createFurnaceView } from "./scene";

export const starFurnaceModule: GameModule3D<FurnaceState> = { definition: starFurnace3D, createView: createFurnaceView };
