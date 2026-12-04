import type { GameModule3D } from "../../../game-engine/play3d/types";
import { ghostHideAndSeek3D } from "./game";
import type { GhostState } from "./rules";
import { createGhostView } from "./scene";

export const ghostHideAndSeekModule: GameModule3D<GhostState> = { definition: ghostHideAndSeek3D, createView: createGhostView };
