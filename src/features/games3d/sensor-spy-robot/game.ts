import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { PALETTE_Y, caseOf, museumOf, paletteX, sensorSpyRobot, type SpyState } from "./rules";

export const sensorSpy3D = fromStageRules(sensorSpyRobot, {
  plane: "floor",
  hint: (state: SpyState) => (state.lab || state.tries > 0 || state.program.length ? null : { text: "Tap a block to add it", from: { x: paletteX(museumOf(0), 3), y: PALETTE_Y }, to: { x: paletteX(museumOf(0), 3), y: PALETTE_Y } }),
  pills: (state, level) => {
    const found = caseOf(level);
    return found ? [found.text(state.lab!.tune.values.value)] : [];
  },
});
