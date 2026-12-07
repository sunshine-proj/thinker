import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { gapSpot, pipeLevelOf, pipePuzzle, type PipeState } from "./rules";

export const pipePuzzle3D = fromStageRules(pipePuzzle, {
  plane: "wall",
  hint: (state: PipeState) => (state.pieces[0] !== -1 ? null : { text: "Tap the gap", from: gapSpot(pipeLevelOf(0), 0), to: gapSpot(pipeLevelOf(0), 0) }),
});
