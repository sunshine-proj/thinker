import type { GameModule3D } from "../../../game-engine/play3d/types";
import { planetBakery3D } from "./game";
import type { BakeryState } from "./rules";
import { createBakeryView } from "./scene";

export const planetBakeryModule: GameModule3D<BakeryState> = { definition: planetBakery3D, createView: createBakeryView };
