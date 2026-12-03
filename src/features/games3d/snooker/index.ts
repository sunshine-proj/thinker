import type { GameModule3D } from "../../../game-engine/play3d/types";
import { snooker, type SnookerState } from "./game";
import { createSnookerView } from "./scene";

export const snookerModule: GameModule3D<SnookerState> = { definition: snooker, createView: createSnookerView };
