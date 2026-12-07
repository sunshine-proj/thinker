import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { caseOf, stageX, stageY, strokeNow, swing, tennisPhysics, type TennisState } from "./rules";

export const tennisPhysics3D = fromStageRules(tennisPhysics, {
  plane: "wall",
  hint: (state: TennisState) => (state.lab || state.shot || state.tune.values.speed !== 20 ? null : { text: "Drag right to hit harder", from: { x: stageX(3), y: stageY(4) }, to: { x: stageX(7), y: stageY(4) } }),
  pills: (state, level) => {
    const found = caseOf(level);
    if (found) return [found.text(state.lab!.tune.values.value)];
    const { speed, angle } = swing(state, level);
    const [from, to] = strokeNow(state, level).land;
    return [`${speed.toFixed(1)} m/s · ${angle}°`, `Land ${from}–${to} m`];
  },
});
