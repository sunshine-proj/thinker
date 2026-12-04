import type { GameModule3D } from "../../../game-engine/play3d/types";
import { magneticPull, type PullState } from "./game";
import { createPullView } from "./scene";

export const magneticPullModule: GameModule3D<PullState> = { definition: magneticPull, createView: createPullView };
