import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { CONTROL_Y, GEL_IDS, notchX, showOf, stageLightShow, type LightShowState } from "./rules";

export const stageLightShow3D = fromStageRules(stageLightShow, {
  plane: "wall",
  hint: (state: LightShowState) =>
    state.events.length > 0 ? null : { text: "Drag a spotlight dial", from: { x: notchX(2, state.dials[2]), y: CONTROL_Y }, to: { x: notchX(2, 0), y: CONTROL_Y } },
  pills: (state: LightShowState, level) => (showOf(level).kind === "mix" ? [] : [`Gels in: ${GEL_IDS.filter((id) => state.gels[id]).join(" + ") || "none"}`]),
});
