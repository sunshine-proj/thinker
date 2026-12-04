import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { kingfisherDive, pondOf, toStage, type KingfisherState } from "./rules";

export const kingfisherDive3D = fromStageRules(kingfisherDive, {
  plane: "wall",
  hint: (state: KingfisherState) => (state.divesUsed === 0 && !state.dragging ? { text: "Drag on the water to aim, let go to dive", from: toStage(state.aim.x, state.aim.y), to: toStage(state.aim.x + 0.4, state.aim.y - 0.5) } : null),
  pills: (_state: KingfisherState, level) => [`Branch ${pondOf(level).perch.height.toFixed(1)} m up`],
});
