import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { DECK, caseOf, pirateCargoShip, voyageOf, nextItem, type PirateState } from "./rules";

export const pirateCargoShip3D = fromStageRules(pirateCargoShip, {
  plane: "wall",
  hint: (state: PirateState) => (state.placed.length || state.aim !== 0 ? null : { text: "Drag along the deck", from: { x: DECK.x, y: 230 }, to: { x: DECK.x + 150, y: 230 } }),
  pills: (state: PirateState, level) => {
    const found = caseOf(level);
    if (found) return [found.text(state.lab!.tune.values.value), "Drag, then Load"];
    const item = nextItem(voyageOf(level), state);
    return item ? [`Next: ${item.name} ${item.tonnes} t`] : ["All aboard"];
  },
});
