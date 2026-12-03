import type { GameModule3D } from "../../../game-engine/play3d/types";
import { miniGolf, type GolfState } from "./game";
import { createGolfView } from "./scene";

export const miniGolfModule: GameModule3D<GolfState> = { definition: miniGolf, createView: createGolfView };
