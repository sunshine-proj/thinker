import type { GameModule3D } from "../../../game-engine/play3d/types";
import { dynamoDisco3D } from "./game";
import type { DiscoState } from "./rules";
import { createDiscoView } from "./scene";

export const dynamoDiscoModule: GameModule3D<DiscoState> = { definition: dynamoDisco3D, createView: createDiscoView };
