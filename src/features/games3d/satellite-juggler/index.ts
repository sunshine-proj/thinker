import type { GameModule3D } from "../../../game-engine/play3d/types";
import { satelliteJuggler3D } from "./game";
import type { JugglerState } from "./rules";
import { createJugglerView } from "./scene";

export const satelliteJugglerModule: GameModule3D<JugglerState> = { definition: satelliteJuggler3D, createView: createJugglerView };
