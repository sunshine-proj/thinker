import type { GameModule3D } from "../../../game-engine/play3d/types";
import { shadowPuppets3D } from "./game";
import type { PuppetState } from "./rules";
import { createPuppetView } from "./scene";

export const shadowPuppetsModule: GameModule3D<PuppetState> = { definition: shadowPuppets3D, createView: createPuppetView };
