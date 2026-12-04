import type { GameModule3D } from "../../../game-engine/play3d/types";
import { moleculeMoshPit3D } from "./game";
import type { MoshState } from "./rules";
import { createMoshView } from "./scene";

export const moleculeMoshPitModule: GameModule3D<MoshState> = { definition: moleculeMoshPit3D, createView: createMoshView };
