import type { GameModule3D } from "../../../game-engine/play3d/types";
import { solarSystemBuilder3D } from "./game";
import type { SystemState } from "./rules";
import { createSystemView } from "./scene";

export const solarSystemBuilderModule: GameModule3D<SystemState> = { definition: solarSystemBuilder3D, createView: createSystemView };
