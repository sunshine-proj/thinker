import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { MAX_FIELD, auroraGuardians, type AuroraState } from "./rules";

export const auroraGuardians3D = fromStageRules(auroraGuardians, {
  plane: "wall",
  hint: (state: AuroraState) => (state.strength > 0.1 || state.clock > 6 ? null : { text: "Drag on the sky to turn the field lines", from: { x: 480, y: 200 }, to: { x: 640, y: 300 } }),
  pills: (state) => [`Field ${state.strength.toFixed(1)} of ${MAX_FIELD}`],
});
