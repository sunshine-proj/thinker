import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { SHIELD_ORDER, TRAY, greenhouseOf, radiationGoalie, SLOT_X, type GoalieState } from "./rules";

export const radiationGoalie3D = fromStageRules(radiationGoalie, {
  plane: "wall",
  hint: (state: GoalieState) => {
    if (state.phase !== "building" || state.shields.flat().some(Boolean)) return null;
    const first = Math.max(0, SHIELD_ORDER.indexOf(state.selected));
    const lanes = state.shields.length;
    const topLane = 270 - ((lanes - 1) * (lanes >= 4 ? 92 : 110)) / 2;
    return { text: "Drag a shield into a lane", from: { x: TRAY.x, y: TRAY.y0 + first * TRAY.step }, to: { x: SLOT_X[1]!, y: topLane } };
  },
  pills: (_state, level) => [`Half-life ${greenhouseOf(level).halfLife} s`],
});
