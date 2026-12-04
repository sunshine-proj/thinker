import type { GameModule3D } from "../../../game-engine/play3d/types";
import { hotAirBalloonRace3D } from "./game";
import type { BalloonRaceState } from "./rules";
import { createRaceView } from "./scene";

export const hotAirBalloonRaceModule: GameModule3D<BalloonRaceState> = { definition: hotAirBalloonRace3D, createView: createRaceView };
