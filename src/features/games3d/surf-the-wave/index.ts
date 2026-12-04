import type { GameModule3D } from "../../../game-engine/play3d/types";
import { surfTheWave3D } from "./game";
import type { SurfState } from "./rules";
import { createSurfView } from "./scene";

export const surfTheWaveModule: GameModule3D<SurfState> = { definition: surfTheWave3D, createView: createSurfView };
