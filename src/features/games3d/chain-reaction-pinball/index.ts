import type { GameModule3D } from "../../../game-engine/play3d/types";
import { chainReactionPinball3D } from "./game";
import type { ReactorState } from "./rules";
import { createReactorView } from "./scene";

export const chainReactionPinballModule: GameModule3D<ReactorState> = { definition: chainReactionPinball3D, createView: createReactorView };
