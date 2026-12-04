import type { GameModule3D } from "../../../game-engine/play3d/types";
import { atomBuilder3D } from "./game";
import type { AtomState } from "./rules";
import { createAtomView } from "./scene";

export const atomBuilderModule: GameModule3D<AtomState> = { definition: atomBuilder3D, createView: createAtomView };
