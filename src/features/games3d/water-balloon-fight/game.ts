import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { stageX, stageY, waterBalloonFight, type WaterState } from "./rules";

export const waterBalloonFight3D = fromStageRules(waterBalloonFight, {
  plane: "wall",
  hint: (state: WaterState) => (state.thrown > 0 || state.tune.values.angle !== 45 || state.tune.values.speed !== 7 ? null : { text: "Drag to aim", from: { x: stageX(1), y: stageY(2) }, to: { x: stageX(3), y: stageY(2) } }),
  pills: (state) => [`${state.tune.values.angle}° · ${state.tune.values.speed.toFixed(1)} m/s`],
});
