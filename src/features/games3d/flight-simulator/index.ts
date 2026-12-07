import type { GameModule3D } from "../../../game-engine/play3d/types";
import { flightSimulator3D } from "./game";
import type { FlyState } from "./rules";
import { createFlightView } from "./scene";

export const flightSimulatorModule: GameModule3D<FlyState> = { definition: flightSimulator3D, createView: createFlightView };
