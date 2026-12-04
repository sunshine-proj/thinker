import type { GameModule3D } from "../../../game-engine/play3d/types";
import { rollingRace3D } from "./game";
import type { RaceState } from "./rules";
import { createRaceView } from "./scene";

export const rollingRaceModule: GameModule3D<RaceState> = { definition: rollingRace3D, createView: createRaceView };
