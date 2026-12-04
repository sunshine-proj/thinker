import type { GameModule3D } from "../../../game-engine/play3d/types";
import { massMagicMarket3D } from "./game";
import type { MarketState } from "./rules";
import { createMarketView } from "./scene";

export const massMagicMarketModule: GameModule3D<MarketState> = { definition: massMagicMarket3D, createView: createMarketView };
