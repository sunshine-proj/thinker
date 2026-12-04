import { fromStageRules } from "../../../game-engine/play3d/stageRules";
import { BEAKER, SHELF, WATER_CELSIUS, caseOf, materialDetective, massOf, type DetectiveState } from "./rules";

export const materialDetective3D = fromStageRules(materialDetective, {
  plane: "wall",
  hint: (state: DetectiveState) => (state.dunks.length > 0 ? null : { text: "Tap the beaker to drop the block in", from: SHELF[0]!, to: BEAKER }),
  pills: (state, level) => [`Block ${massOf(state)} kg at ${caseOf(level).hotCelsius} °C`, `Water ${caseOf(level).waterKg} kg at ${WATER_CELSIUS} °C${caseOf(level).cup ? `, cup ${caseOf(level).cup} J/K` : ""}`],
});
