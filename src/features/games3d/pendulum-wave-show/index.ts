import type { GameModule3D } from "../../../game-engine/play3d/types";
import { pendulumWaveShow3D } from "./game";
import type { PendulumShowState } from "./rules";
import { createPendulumShowView } from "./scene";

export const pendulumWaveShowModule: GameModule3D<PendulumShowState> = { definition: pendulumWaveShow3D, createView: createPendulumShowView };
