import type { GameModule3D } from "../../../game-engine/play3d/types";
import { pirateCargoShip3D } from "./game";
import type { PirateState } from "./rules";
import { createPirateView } from "./scene";

export const pirateCargoShipModule: GameModule3D<PirateState> = { definition: pirateCargoShip3D, createView: createPirateView };
