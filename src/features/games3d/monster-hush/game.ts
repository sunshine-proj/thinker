import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { crestPoint, hushLevelOf, monsterHush, upcomingRoar, type HushState } from "./rules";

export const monsterHush3D = fromStageRules(monsterHush, {
  plane: "wall",
  hint: (state: HushState) => {
    if (state.dragging || state.time > 6) return null;
    const roar = upcomingRoar(0, 0);
    return { text: "Drag the blue ball", from: crestPoint(state.horn), to: crestPoint({ amplitude: roar.amplitude, phase: roar.phase + Math.PI }) };
  },
  pills: (state: HushState, level) => [`Bedtime ${Math.min(hushLevelOf(level).duration, Math.floor(state.time))} of ${hushLevelOf(level).duration} s`],
});
