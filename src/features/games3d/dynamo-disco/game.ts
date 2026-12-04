import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { calculateDynamoCurrent } from "../../../physics/electromagnetism";
import { DYNAMO, dynamoDisco, loadOf, voltageOf, type DiscoState } from "./rules";

export const dynamoDisco3D = fromStageRules(dynamoDisco, {
  plane: "wall",
  hint: (state: DiscoState) => (state.strokes > 0 ? null : { text: "Tap the bike to pedal", from: { x: 235, y: 340 }, to: { x: 235, y: 340 } }),
  pills: (state) => [`${voltageOf(state).toFixed(1)} V · ${calculateDynamoCurrent(DYNAMO, state.spin, loadOf(state.on)).toFixed(2)} A`],
});
