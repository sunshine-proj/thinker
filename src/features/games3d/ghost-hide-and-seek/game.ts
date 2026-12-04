import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { cellCentre, dialOf, ghostHideAndSeek, ghostLevelOf, type GhostState } from "./rules";

export const ghostHideAndSeek3D = fromStageRules(ghostHideAndSeek, {
  plane: "wall",
  hint: (state: GhostState) => {
    if (state.time > 12 || state.releases > 0 || Object.keys(state.placed).length > 0) return null;
    const slot = cellCentre(ghostLevelOf(0).slots[0]!);
    return { text: "Tap a dashed room", from: slot, to: slot };
  },
  pills: (_state: GhostState, level) => {
    const dial = dialOf(level);
    return dial ? [`${dial.name}: drag across`] : ["Tap rooms to change pieces"];
  },
});
