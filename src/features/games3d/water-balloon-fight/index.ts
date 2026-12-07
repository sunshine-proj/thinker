import type { GameModule3D } from "../../../game-engine/play3d/types";
import { waterBalloonFight3D } from "./game";
import type { WaterState } from "./rules";
import { createFightView } from "./scene";

export const waterBalloonFightModule: GameModule3D<WaterState> = { definition: waterBalloonFight3D, createView: createFightView };
