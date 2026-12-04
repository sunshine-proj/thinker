import type { GameModule3D } from "../../../game-engine/play3d/types";
import { bottleBand3D } from "./game";
import type { BandState } from "./rules";
import { createBandView } from "./scene";

export const bottleBandModule: GameModule3D<BandState> = { definition: bottleBand3D, createView: createBandView };
