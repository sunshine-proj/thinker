import type { GameModule3D } from "../../../game-engine/play3d/types";
import { kaleidoscopeStudio3D } from "./game";
import type { KaleidoscopeState } from "./rules";
import { createKaleidoscopeView } from "./scene";

export const kaleidoscopeStudioModule: GameModule3D<KaleidoscopeState> = { definition: kaleidoscopeStudio3D, createView: createKaleidoscopeView };
