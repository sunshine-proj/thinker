import type { GameModule3D } from "../../../game-engine/play3d/types";
import { popcornParty3D } from "./game";
import type { PopcornState } from "./rules";
import { createPopcornView } from "./scene";

export const popcornPartyModule: GameModule3D<PopcornState> = { definition: popcornParty3D, createView: createPopcornView };
