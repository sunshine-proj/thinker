import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SITES, calculateSwingPeriod, skyCraneStacker, type CraneState } from "./rules";

export const skyCraneStacker3D = fromStageRules(skyCraneStacker, {
  plane: "wall",
  hint: (state: CraneState) => (state.tower.length > 0 || state.dropping !== null || state.hooked === null ? null : { text: "Tap to drop the block", from: { x: 480, y: 330 }, to: { x: 480, y: 330 } }),
  pills: (_state, level) => [`Swing period ${calculateSwingPeriod(SITES[level]!).toFixed(1)} s`],
});
