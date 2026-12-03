import type { GameModule3D } from "../../../game-engine/play3d/types";
import { tankDuel, type TankState } from "./game";
import { createTankView } from "./scene";

export const tankDuelModule: GameModule3D<TankState> = { definition: tankDuel, createView: createTankView };
