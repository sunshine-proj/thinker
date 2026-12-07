import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { caseOf, potionRacers, tubeX, type PotionState } from "./rules";

export const potionRacers3D = fromStageRules(potionRacers, {
  plane: "wall",
  hint: (state: PotionState) => (state.tries > 0 || state.pours.join() !== "bee,moon" ? null : { text: "Tap a tube", from: { x: tubeX(0, 0), y: 270 }, to: { x: tubeX(0, 0), y: 270 } }),
  pills: (state: PotionState, level) => {
    const found = caseOf(level);
    return found ? [found.text(state.lab!.tune.values.value), "Drag, then Drop!"] : [`Tube ${state.selected + 1}`];
  },
});
