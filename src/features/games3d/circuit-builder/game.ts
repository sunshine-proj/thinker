import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { boardOf, circuitBuilder, traySpot, specOf, type BuilderState } from "./rules";

export const circuitBuilder3D = fromStageRules(circuitBuilder, {
  plane: "floor",
  hint: (state: BuilderState) => (state.build.placed.some(Boolean) ? null : { text: "Pick a part, then tap a socket", from: traySpot(specOf(0).parts.length, 0), to: traySpot(specOf(0).parts.length, 0) }),
  pills: (_state, level) => [`Target ${((boardOf(level).volts / boardOf(level).targetOhms) * 1000).toFixed(0)} mA`, `Max ${boardOf(level).ratingWatts} W each`],
});
