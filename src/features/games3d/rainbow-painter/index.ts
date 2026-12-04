import type { GameModule3D } from "../../../game-engine/play3d/types";
import { rainbowPainter3D } from "./game";
import type { PainterState } from "./rules";
import { createPainterView } from "./scene";

export const rainbowPainterModule: GameModule3D<PainterState> = { definition: rainbowPainter3D, createView: createPainterView };
