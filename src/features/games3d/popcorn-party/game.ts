import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { KNOB, popcornParty, type PopcornState } from "./rules";

export const popcornParty3D = fromStageRules(popcornParty, {
  plane: "wall",
  hint: (state: PopcornState) => (state.flame > 0 ? null : { text: "Drag the flame knob, or hold Hotter", from: { x: KNOB.x, y: KNOB.y }, to: { x: KNOB.x + KNOB.width * 0.7, y: KNOB.y } }),
  pills: (state) => [state.pan > 150 && state.shakes === 0 ? "Tap the pan to shake it" : `${state.burnt} burnt`],
});
