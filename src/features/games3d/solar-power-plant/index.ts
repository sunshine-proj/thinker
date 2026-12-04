import type { GameModule3D } from "../../../game-engine/play3d/types";
import { solarPowerPlant3D } from "./game";
import type { SolarState } from "./rules";
import { createSolarView } from "./scene";

export const solarPowerPlantModule: GameModule3D<SolarState> = { definition: solarPowerPlant3D, createView: createSolarView };
