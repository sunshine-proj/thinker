import type { GameModule3D } from "../../../game-engine/play3d/types";
import { particleZoo3D } from "./game";
import type { ZooState } from "./rules";
import { createZooView } from "./scene";

export const particleZooModule: GameModule3D<ZooState> = { definition: particleZoo3D, createView: createZooView };
