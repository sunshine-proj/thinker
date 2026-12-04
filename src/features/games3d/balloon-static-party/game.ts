import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { balloonStaticParty, type BalloonState } from "./rules";

export const balloonStaticParty3D = fromStageRules(balloonStaticParty, {
  plane: "wall",
  hint: (state: BalloonState) => (state.rubs > 0 ? null : { text: "Tap the hair to rub balloon A", from: { x: 150, y: 330 }, to: { x: 150, y: 330 } }),
  pills: (state) => [`Gap ${(state.shown * 100).toFixed(1)} cm`],
});
