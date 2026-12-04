import type { GameModule3D } from "../../../game-engine/play3d/types";
import { operaGlassSmash3D } from "./game";
import type { GlassState } from "./rules";
import { createOperaView } from "./scene";

export const operaGlassSmashModule: GameModule3D<GlassState> = { definition: operaGlassSmash3D, createView: createOperaView };
