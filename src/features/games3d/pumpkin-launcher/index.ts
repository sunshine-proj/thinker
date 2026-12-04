import type { GameModule3D } from "../../../game-engine/play3d/types";
import { pumpkinLauncher3D } from "./game";
import type { PumpkinState } from "./rules";
import { createPumpkinView } from "./scene";

export const pumpkinLauncherModule: GameModule3D<PumpkinState> = { definition: pumpkinLauncher3D, createView: createPumpkinView };
