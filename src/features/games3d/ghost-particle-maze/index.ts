import type { GameModule3D } from "../../../game-engine/play3d/types";
import { ghostParticleMaze3D } from "./game";
import type { GhostMazeState } from "./rules";
import { createMazeView } from "./scene";

export const ghostParticleMazeModule: GameModule3D<GhostMazeState> = { definition: ghostParticleMaze3D, createView: createMazeView };
