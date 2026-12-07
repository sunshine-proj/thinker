import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { furnaceOf } from "./furnace";
import { STAGE_CORE, starFurnace, type FurnaceState } from "./rules";

export const starFurnace3D = fromStageRules(starFurnace, {
  plane: "wall",
  hint: (state: FurnaceState) => (state.lab.shots > 0 || state.lab.tune.values.value !== 5 ? null : { text: "Drag up to heat the core", from: { x: STAGE_CORE.x, y: 380 }, to: { x: STAGE_CORE.x, y: 230 } }),
  pills: (state, level) => [furnaceOf(level).text(state.lab.tune.values.value)],
});
