import type { GameModule3D } from "../../../game-engine/play3d/types";
import { tennisPhysics3D } from "./game";
import type { TennisState } from "./rules";
import { createTennisView } from "./scene";

export const tennisPhysicsModule: GameModule3D<TennisState> = { definition: tennisPhysics3D, createView: createTennisView };
