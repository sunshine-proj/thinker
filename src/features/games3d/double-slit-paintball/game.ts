import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { beamText } from "./beam";
import { BARRIER, beamOf, doubleSlitPaintball, slitY, type PaintState } from "./rules";

export const doubleSlitPaintball3D = fromStageRules(doubleSlitPaintball, {
  plane: "wall",
  hint: (state: PaintState) => (state.time > 12 || state.slitGrip || state.fired > 0 || state.settings.d !== 2 ? null : { text: "Drag a slit towards the other", from: { x: BARRIER.x, y: slitY(2).upper }, to: { x: BARRIER.x, y: slitY(1).upper } }),
  pills: (state: PaintState, level) => {
    const found = beamOf(level);
    if (found) return [beamText(found, state.beam!.tune.values.beam), "Drag across"];
    return [`${state.settings.v} V electrons`, `${state.dots.length} dots`];
  },
});
