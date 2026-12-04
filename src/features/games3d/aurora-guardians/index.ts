import type { GameModule3D } from "../../../game-engine/play3d/types";
import { auroraGuardians3D } from "./game";
import type { AuroraState } from "./rules";
import { createAuroraView } from "./scene";

export const auroraGuardiansModule: GameModule3D<AuroraState> = { definition: auroraGuardians3D, createView: createAuroraView };
