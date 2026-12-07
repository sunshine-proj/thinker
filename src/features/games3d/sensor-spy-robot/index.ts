import type { GameModule3D } from "../../../game-engine/play3d/types";
import { sensorSpy3D } from "./game";
import type { SpyState } from "./rules";
import { createSpyView } from "./scene";

export const sensorSpyRobotModule: GameModule3D<SpyState> = { definition: sensorSpy3D, createView: createSpyView };
