import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { colourName } from "../../../game-engine/play3d/photonKnob";
import { atomDisco, type DiscoState } from "./rules";

export const atomDisco3D = fromStageRules(atomDisco, {
  plane: "wall",
  hint: (state: DiscoState) => (state.time > 12 || state.tune.grip || state.fired > 0 || state.tune.values.wavelength !== 550 ? null : { text: "Drag across to change the colour", from: { x: 360, y: 150 }, to: { x: 220, y: 150 } }),
  pills: (state: DiscoState) => [`${state.tune.values.wavelength.toFixed(1)} nm · ${colourName(state.tune.values.wavelength)}`],
});
