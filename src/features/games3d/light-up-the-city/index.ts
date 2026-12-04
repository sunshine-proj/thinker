import type { GameModule3D } from "../../../game-engine/play3d/types";
import { lightUpTheCity3D } from "./game";
import type { CityState } from "./rules";
import { createCityView } from "./scene";

export const lightUpTheCityModule: GameModule3D<CityState> = { definition: lightUpTheCity3D, createView: createCityView };
