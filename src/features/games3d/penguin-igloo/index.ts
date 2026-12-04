import type { GameModule3D } from "../../../game-engine/play3d/types";
import { penguinIgloo3D } from "./game";
import type { IglooState } from "./rules";
import { createIglooView } from "./scene";

export const penguinIglooModule: GameModule3D<IglooState> = { definition: penguinIgloo3D, createView: createIglooView };
