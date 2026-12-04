import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SHELF, cardX, massMagicMarket, stallOf, type MarketState } from "./rules";

export const massMagicMarket3D = fromStageRules(massMagicMarket, {
  plane: "wall",
  hint: (state: MarketState) => (state.zaps > 0 ? null : { text: "Tap nuclei on the shelf, then press Zap!", from: { x: cardX(0), y: SHELF.y }, to: { x: cardX(0), y: SHELF.y } }),
  pills: (state, level) => [`Zaps left ${Math.max(0, stallOf(level).zaps - state.zaps)}`, `${state.energy.toFixed(1)} of ${stallOf(level).target} MeV`],
});
