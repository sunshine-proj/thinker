import type { GameModule3D } from "../../../game-engine/play3d/types";
import { treehouseBridges3D } from "./game";
import type { BridgeState } from "./rules";
import { createBridgeView } from "./scene";

export const treehouseBridgesModule: GameModule3D<BridgeState> = { definition: treehouseBridges3D, createView: createBridgeView };
