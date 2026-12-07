import type { GameModule3D } from "../../../game-engine/play3d/types";
import { reactorOperator3D } from "./game";
import type { ReactorState } from "./rules";
import { createReactorView } from "./scene";

export const reactorOperatorModule: GameModule3D<ReactorState> = { definition: reactorOperator3D, createView: createReactorView };
