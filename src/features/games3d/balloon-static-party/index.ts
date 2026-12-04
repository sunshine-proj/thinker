import type { GameModule3D } from "../../../game-engine/play3d/types";
import { balloonStaticParty3D } from "./game";
import type { BalloonState } from "./rules";
import { createBalloonView } from "./scene";

export const balloonStaticPartyModule: GameModule3D<BalloonState> = { definition: balloonStaticParty3D, createView: createBalloonView };
