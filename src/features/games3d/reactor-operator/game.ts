import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { CRITICAL_INSERTION, reactorLevelOf, reactorOperator, type ReactorState } from "./rules";

export const reactorOperator3D = fromStageRules(reactorOperator, {
  plane: "wall",
  hint: (state: ReactorState) => (state.tune.values.rods !== CRITICAL_INSERTION ? null : { text: "Drag up to pull the rods out", from: { x: 760, y: 380 }, to: { x: 760, y: 250 } }),
  pills: (state, level) => [`Rods ${state.tune.values.rods.toFixed(1)} % in`, `Target ${(reactorLevelOf(level).target * 100).toFixed(0)} %`],
});
