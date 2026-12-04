import type { GameModule3D } from "../../../game-engine/play3d/types";
import { iceCreamRescue3D } from "./game";
import type { IceCreamState } from "./rules";
import { createRescueView } from "./scene";

export const iceCreamRescueModule: GameModule3D<IceCreamState> = { definition: iceCreamRescue3D, createView: createRescueView };
