import type { GameModule3D } from "../../../game-engine/play3d/types";
import { doubleSlitPaintball3D } from "./game";
import type { PaintState } from "./rules";
import { createPaintView } from "./scene";

export const doubleSlitPaintballModule: GameModule3D<PaintState> = { definition: doubleSlitPaintball3D, createView: createPaintView };
