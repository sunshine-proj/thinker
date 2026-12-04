import type { GameModule3D } from "../../../game-engine/play3d/types";
import { kingfisherDive3D } from "./game";
import type { KingfisherState } from "./rules";
import { createKingfisherView } from "./scene";

export const kingfisherDiveModule: GameModule3D<KingfisherState> = { definition: kingfisherDive3D, createView: createKingfisherView };
