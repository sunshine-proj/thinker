import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { HAND, SLING_RADIUS, STALLS, slingToss, toStage, type SlingState } from "./rules";

const hand = toStage(HAND.x, HAND.y);

export const slingToss3D = fromStageRules(slingToss, {
  plane: "wall",
  hint: (state: SlingState) => (state.thrown > 0 || state.phase !== "idle" ? null : { text: "Hold to whirl, lift to let go", from: { x: hand.x + 110, y: hand.y - 90 }, to: { x: hand.x + 110, y: hand.y - 90 } }),
  pills: (state, level) => [`Top whirl speed ${(STALLS[level]!.maxSpin * SLING_RADIUS).toFixed(1)} m/s`, ...(state.last ? [`Last throw ${state.last.speed.toFixed(1)} m/s at ${state.last.angleDegrees.toFixed(0)}°`] : [])],
});
