import type { GameModule3D } from "../../../game-engine/play3d/types";
import { spaceHockey3D } from "./game";
import type { HockeyState } from "./rules";
import { createRinkView } from "./scene";

export const spaceHockeyModule: GameModule3D<HockeyState> = { definition: spaceHockey3D, createView: createRinkView };
