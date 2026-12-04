import type { GameModule3D } from "../../../game-engine/play3d/types";
import { rocketBuilder, type RocketState } from "./game";
import { createRocketView } from "./scene";

export const rocketBuilderModule: GameModule3D<RocketState> = { definition: rocketBuilder, createView: createRocketView };
