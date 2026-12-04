import type { GameModule3D } from "../../../game-engine/play3d/types";
import { sparkSoccer3D } from "./game";
import type { SoccerState } from "./rules";
import { createSoccerView } from "./scene";

export const sparkSoccerModule: GameModule3D<SoccerState> = { definition: sparkSoccer3D, createView: createSoccerView };
