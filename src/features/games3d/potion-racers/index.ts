import type { GameModule3D } from "../../../game-engine/play3d/types";
import { potionRacers3D } from "./game";
import type { PotionState } from "./rules";
import { createPotionView } from "./scene";

export const potionRacersModule: GameModule3D<PotionState> = { definition: potionRacers3D, createView: createPotionView };
