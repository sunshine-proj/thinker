import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SEA, holdText, submarineExplorer, type SubState } from "./rules";

export const submarineExplorer3D = fromStageRules(submarineExplorer, {
  plane: "wall",
  hint: (state: SubState) => (state.depth > 1 ? null : { text: "Hold down here to sink", from: { x: SEA.subX, y: 300 }, to: { x: SEA.subX, y: 300 } }),
  pills: (state: SubState) => [`Depth ${state.depth.toFixed(1)} m`, ...(holdText(state) ? [holdText(state)!] : [])],
});
