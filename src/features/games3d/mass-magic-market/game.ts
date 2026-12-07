import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SHELF, caseOf, cardX, massMagicMarket, stallOf, type MarketState } from "./rules";

export const massMagicMarket3D = fromStageRules(massMagicMarket, {
  plane: "wall",
  hint: (state: MarketState) => {
    if (state.lab) return state.lab.shots > 0 ? null : { text: "Drag the marker, then press Zap!", from: { x: 380, y: 330 }, to: { x: 580, y: 330 } };
    return state.zaps > 0 ? null : { text: "Tap nuclei on the shelf, then press Zap!", from: { x: cardX(0), y: SHELF.y }, to: { x: cardX(0), y: SHELF.y } };
  },
  pills: (state, level) => {
    const found = caseOf(level);
    if (found) return [found.text(state.lab!.tune.values.value)];
    return [`Zaps left ${Math.max(0, stallOf(level).zaps - state.zaps)}`, `${state.energy.toFixed(1)} of ${stallOf(level).target} MeV`];
  },
});
