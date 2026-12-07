import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { paperPlaneContest, type PlaneState } from "./rules";

export const paperPlaneContest3D = fromStageRules(paperPlaneContest, {
  plane: "wall",
  hint: (state: PlaneState) => (state.throws > 0 || state.tune.values.aspect !== 2 ? null : { text: "Drag across: longer wings", from: { x: 420, y: 220 }, to: { x: 580, y: 220 } }),
  pills: (state: PlaneState) => [`Wings ${state.tune.values.aspect.toFixed(1)}`, `Nose ${state.tune.values.angle.toFixed(1)}°`],
});
