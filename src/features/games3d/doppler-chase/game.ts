import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { ARROW, arrowX, caseOf, dopplerChase, type DopplerState, type Match } from "./rules";

const base = fromStageRules(dopplerChase, {
  plane: "wall",
  hint: (state: DopplerState) => {
    if (state.misses > 0 || state.dragging || state.drivingSince !== null || state.solved) return null;
    const spec = caseOf(0) as Match;
    return { text: "Drag the speed arrow", from: { x: arrowX(spec, state.speed), y: ARROW.y }, to: { x: arrowX(spec, state.speed) + 150, y: ARROW.y } };
  },
  pills: (_state: DopplerState, level) => {
    const spec = caseOf(level);
    return [spec.kind === "match" ? "Match the pitch heard" : `Hold the jingle true, close behind · ${spec.limit} s`];
  },
});

export const dopplerChase3D: typeof base = {
  ...base,
  // In a chase the two buttons are the pedals, and there is nothing to start.
  actionLabel: (state, actionId) => (state.kind !== "chase" ? null : actionId === "slower" ? "Brake" : actionId === "faster" ? "Gas" : null),
  available: (state, actionId) => state.kind !== "chase" || actionId !== "go",
};
