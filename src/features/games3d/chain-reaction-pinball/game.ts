import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { chainReactionPinball, measuredK, powerOf, reactorLevelOf, type ReactorState } from "./rules";

export const chainReactionPinball3D = fromStageRules(chainReactionPinball, {
  plane: "floor",
  hint: (state: ReactorState) => (state.time > 4 || state.depth.left + state.depth.right > 0 ? null : { text: "Hold one half of the reactor to push its rods in", from: { x: 120, y: 260 }, to: { x: 120, y: 260 } }),
  pills: (state, level) => {
    const k = measuredK(state);
    const [low, high] = reactorLevelOf(level).band;
    return [`${powerOf(state).toFixed(0)} fissions/s (want ${low}–${high})`, k === null ? "k = …" : `k ≈ ${k.toFixed(2)}`];
  },
});
