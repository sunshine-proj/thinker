import type { GameModule3D } from "../../../game-engine/play3d/types";
import { dopplerChase3D } from "./game";
import type { DopplerState } from "./rules";
import { createDopplerView } from "./scene";

export const dopplerChaseModule: GameModule3D<DopplerState> = { definition: dopplerChase3D, createView: createDopplerView };
