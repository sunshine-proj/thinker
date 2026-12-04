import type { GameModule3D } from "../../../game-engine/play3d/types";
import { eclipseChaser3D } from "./game";
import type { EclipseState } from "./rules";
import { createEclipseView } from "./scene";

export const eclipseChaserModule: GameModule3D<EclipseState> = { definition: eclipseChaser3D, createView: createEclipseView };
