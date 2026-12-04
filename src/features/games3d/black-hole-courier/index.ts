import type { GameModule3D } from "../../../game-engine/play3d/types";
import { blackHoleCourier3D } from "./game";
import type { CourierState } from "./rules";
import { createCourierView } from "./scene";

export const blackHoleCourierModule: GameModule3D<CourierState> = { definition: blackHoleCourier3D, createView: createCourierView };
