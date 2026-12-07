import type { GameModule3D } from "../../../game-engine/play3d/types";
import { basketballChallenge3D } from "./game";
import type { HoopState } from "./rules";
import { createHoopView } from "./scene";

export const basketballChallengeModule: GameModule3D<HoopState> = { definition: basketballChallenge3D, createView: createHoopView };
