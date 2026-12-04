import type { GameModule3D } from "../../../game-engine/play3d/types";
import { spinningTopArena3D } from "./game";
import type { ArenaState } from "./rules";
import { createArenaView } from "./scene";

export const spinningTopArenaModule: GameModule3D<ArenaState> = { definition: spinningTopArena3D, createView: createArenaView };
