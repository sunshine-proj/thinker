import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { MATCHES, sparkSoccer, type SoccerState } from "./rules";

export const sparkSoccer3D = fromStageRules(sparkSoccer, {
  plane: "floor",
  hint: (state: SoccerState) => (state.placed.length > 0 || state.kicks > 0 ? null : { text: "Tap the pitch to place a charge", from: { x: 480, y: 120 }, to: { x: 480, y: 120 } }),
  pills: (state, level) => [`Charges left: ${MATCHES[level]!.charges - state.placed.length}`],
});
