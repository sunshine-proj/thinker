import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { lampText, robotOf, solarPowerPlant, type SolarState } from "./rules";

export const solarPowerPlant3D = fromStageRules(solarPowerPlant, {
  plane: "wall",
  hint: (state: SolarState) => (state.time > 12 || state.tune.grip || state.shines > 0 || state.tune.values.wavelength !== 650 ? null : { text: "Drag across to change the colour", from: { x: 420, y: 160 }, to: { x: 260, y: 160 } }),
  pills: (state: SolarState, level) => [lampText(state), robotOf(level).fixedWatts === null ? "Up or down: brightness" : "Brightness is fixed"],
});
