import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { controlSpot, controlText, solarSystemBuilder, systemLevelOf, type SystemState } from "./rules";

export const solarSystemBuilder3D = fromStageRules(solarSystemBuilder, {
  plane: "floor",
  hint: (state: SystemState) => {
    if (state.time > 12 || state.grip || state.runs > 0 || state.values[0] !== 2) return null;
    const from = controlSpot(0, state.values, 0);
    return { text: "Drag the planet in", from, to: { x: from.x - 90, y: from.y } };
  },
  pills: (state: SystemState, level) => {
    const entry = systemLevelOf(level);
    return [controlText(level, state.values, state.selected), ...(entry.controls.length > 1 ? ["Tap another to choose it"] : [])];
  },
});
