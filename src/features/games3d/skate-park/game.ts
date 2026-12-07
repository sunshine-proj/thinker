import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { courseOf, skatePark, type SkateState } from "./rules";

const stage = fromStageRules(skatePark, {
  plane: "wall",
  hint: (state: SkateState) => (state.phase === "ready" && state.tune.values.height === 1.5 ? { text: "Drag the ramp higher", from: { x: 250, y: 380 }, to: { x: 250, y: 300 } } : null),
  pills: (state, level) => [`Ramp ${state.tune.values.height.toFixed(2)} m`, courseOf(level).kind === "loop" ? "Loop: max 7 g" : `Kicker ${state.tune.values.kicker}°`],
});

export const skatePark3D: GameDefinition3D<SkateState> = { ...stage, available: (state) => state.phase === "ready" };
