import type { GameModule3D } from "../../../game-engine/play3d/types";
import { skatePark3D } from "./game";
import type { SkateState } from "./rules";
import { createSkateView } from "./scene";

export const skateParkModule: GameModule3D<SkateState> = { definition: skatePark3D, createView: createSkateView };
