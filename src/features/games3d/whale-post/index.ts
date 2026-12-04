import type { GameModule3D } from "../../../game-engine/play3d/types";
import { whalePost3D } from "./game";
import type { WhaleState } from "./rules";
import { createWhaleView } from "./scene";

export const whalePostModule: GameModule3D<WhaleState> = { definition: whalePost3D, createView: createWhaleView };
