import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import type { GameDefinition3D } from "../../../game-engine/play3d/types";
import { dominoRally, rallyOf, rampTop, type RallyState } from "./rules";

const stage = fromStageRules(dominoRally, {
  plane: "wall",
  hint: (state: RallyState) => (state.released || state.height !== 0.3 ? null : { text: "Drag the ball up the ramp", from: rampTop(0.3), to: rampTop(0.9) }),
  pills: (_state, level) => [`Bell zone ${rallyOf(level).bellFrom}–${rallyOf(level).bellTo} m`, `${rallyOf(level).blocks} × ${rallyOf(level).blockKg} kg`],
});

const HEIGHT_ACTIONS = ["up", "down"];
const BALL_ACTIONS = ["lighter", "heavier"];
export const dominoRally3D: GameDefinition3D<RallyState> = {
  ...stage,
  // A rally sets either the height or the ball, never both.
  available: (state, action) => !state.released && !(rallyOf(state.level).fixedHeight === undefined ? BALL_ACTIONS : HEIGHT_ACTIONS).includes(action),
};
