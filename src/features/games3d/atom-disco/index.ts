import type { GameModule3D } from "../../../game-engine/play3d/types";
import { atomDisco3D } from "./game";
import type { DiscoState } from "./rules";
import { createDiscoView } from "./scene";

export const atomDiscoModule: GameModule3D<DiscoState> = { definition: atomDisco3D, createView: createDiscoView };
