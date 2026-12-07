import type { GameModule3D } from "../../../game-engine/play3d/types";
import { radiationGoalie3D } from "./game";
import type { GoalieState } from "./rules";
import { createRadiationView } from "./scene";

export const radiationGoalieModule: GameModule3D<GoalieState> = { definition: radiationGoalie3D, createView: createRadiationView };
