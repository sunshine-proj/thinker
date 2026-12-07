import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { kiteFestival, windAt, kiteDayOf, type KiteGameState } from "./rules";

export const kiteFestival3D = fromStageRules(kiteFestival, {
  plane: "wall",
  hint: (state: KiteGameState) => (state.time > 8 || state.grip || state.tilt !== kiteDayOf(0).startTilt ? null : { text: "Drag up to climb", from: { x: 640, y: 320 }, to: { x: 640, y: 180 } }),
  pills: (state: KiteGameState, level) => [`Tilt ${state.tilt}°`, `Wind ${windAt(kiteDayOf(level), state.time).toFixed(1)} m/s`],
});
